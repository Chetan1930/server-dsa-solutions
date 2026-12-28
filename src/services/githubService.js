const GITHUB_API_TIMEOUT_MS = 15000;
const GITHUB_RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

function requireEnv(env, name) {
  const value = env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function formatGitHubError(prefix, error) {
  const status = error?.status;
  const githubMessage = error?.message || "Unknown GitHub error";
  return new Error(`${prefix}${status ? ` (${status})` : ""}: ${githubMessage}`);
}

function toBase64(content) {
  const bytes = new TextEncoder().encode(content);
  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary);
}

class GitHubRequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function githubRequest(url, { method = "GET", headers, body } = {}) {
  const response = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(GITHUB_API_TIMEOUT_MS),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new GitHubRequestError(
      response.status,
      data.message || `GitHub request failed with ${response.status}`
    );
  }

  return data;
}

async function requestWithRetry(requestFn, retries = 2) {
  let lastError;

  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await requestFn();
    } catch (error) {
      lastError = error;
      const shouldRetry = GITHUB_RETRYABLE_STATUS.has(error?.status);

      if (!shouldRetry || attempt === retries) {
        throw error;
      }

      await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
    }
  }

  throw lastError;
}

export async function commitFile(env, path, content, message) {
  try {
    const githubToken = requireEnv(env, "GITHUB_TOKEN");
    const githubUsername = requireEnv(env, "GITHUB_USERNAME");
    const repoName = requireEnv(env, "REPO_NAME");
    const url = `https://api.github.com/repos/${githubUsername}/${repoName}/contents/${path}`;
    const headers = {
      Authorization: `Bearer ${githubToken}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
      "User-Agent": "dsa-solutions-server",
    };
    const payload = {
      message,
      content: toBase64(content),
    };

    try {
      const existing = await requestWithRetry(() =>
        githubRequest(url, { headers })
      );

      await requestWithRetry(() =>
        githubRequest(url, {
          method: "PUT",
          headers,
          body: {
            ...payload,
            sha: existing.sha,
          },
        })
      );
    } catch (error) {
      if (error?.status !== 404) {
        throw formatGitHubError("GitHub pre-check failed", error);
      }

      try {
        await requestWithRetry(() =>
          githubRequest(url, {
            method: "PUT",
            headers,
            body: payload,
          })
        );
      } catch (createError) {
        throw formatGitHubError("GitHub create failed", createError);
      }
    }
  } catch (error) {
    throw new Error(error?.message || "Failed to commit solution to GitHub");
  }
}
