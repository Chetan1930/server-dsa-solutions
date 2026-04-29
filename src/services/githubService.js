import axios from "axios";

const GITHUB_API_TIMEOUT_MS = 15000;
const GITHUB_RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

function requireEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function formatGitHubError(prefix, error) {
  const status = error?.response?.status;
  const githubMessage = error?.response?.data?.message || error.message || "Unknown GitHub error";
  return new Error(`${prefix}${status ? ` (${status})` : ""}: ${githubMessage}`);
}

async function requestWithRetry(requestFn, retries = 2) {
  let lastError;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await requestFn();
    } catch (error) {
      lastError = error;
      const status = error?.response?.status;
      const shouldRetry = GITHUB_RETRYABLE_STATUS.has(status);

      if (!shouldRetry || attempt === retries) {
        throw error;
      }

      const delayMs = 300 * (attempt + 1);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }

  throw lastError;
}

export async function commitFile(path, content, message) {
  const githubToken = requireEnv("GITHUB_TOKEN");
  const githubUsername = requireEnv("GITHUB_USERNAME");
  const repoName = requireEnv("REPO_NAME");
  const url = `https://api.github.com/repos/${githubUsername}/${repoName}/contents/${path}`;
  const headers = {
    Authorization: `Bearer ${githubToken}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  const payload = {
    message,
    content: Buffer.from(content).toString("base64"),
  };

  try {
    // Check if file exists
    const existing = await requestWithRetry(() =>
      axios.get(url, {
        headers,
        timeout: GITHUB_API_TIMEOUT_MS,
      })
    );

    // If exists → update
    const sha = existing.data.sha;

    await requestWithRetry(() =>
      axios.put(
        url,
        {
          ...payload,
          sha,
        },
        {
          headers,
          timeout: GITHUB_API_TIMEOUT_MS,
        }
      )
    );
  } catch (error) {
    // Create only when the file truly does not exist.
    if (error?.response?.status !== 404) {
      throw formatGitHubError("GitHub pre-check failed", error);
    }

    try {
      await requestWithRetry(() =>
        axios.put(url, payload, {
          headers,
          timeout: GITHUB_API_TIMEOUT_MS,
        })
      );
    } catch (createError) {
      throw formatGitHubError("GitHub create failed", createError);
    }
  }
}
