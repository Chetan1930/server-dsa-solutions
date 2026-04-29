import axios from "axios";

export async function commitFile(path, content, message) {
  const url = `https://api.github.com/repos/${process.env.GITHUB_USERNAME}/${process.env.REPO_NAME}/contents/${path}`;
  const headers = {
    Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };

  try {
    // Check if file exists
    const existing = await axios.get(url, {
      headers,
    });

    // If exists → update
    const sha = existing.data.sha;

    await axios.put(
      url,
      {
        message,
        content: Buffer.from(content).toString("base64"),
        sha,
      },
      { headers }
    );
  } catch (error) {
    // Create only when the file truly does not exist.
    if (error?.response?.status !== 404) {
      const githubMessage =
        error?.response?.data?.message || error.message || "Unknown GitHub error";
      throw new Error(`GitHub pre-check failed: ${githubMessage}`);
    }

    try {
      await axios.put(
        url,
        {
          message,
          content: Buffer.from(content).toString("base64"),
        },
        { headers }
      );
    } catch (createError) {
      const githubMessage =
        createError?.response?.data?.message ||
        createError.message ||
        "Unknown GitHub error";
      throw new Error(`GitHub create failed: ${githubMessage}`);
    }
  }
}
