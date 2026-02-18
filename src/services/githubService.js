import axios from "axios";

export async function commitFile(path, content, message) {
  const url = `https://api.github.com/repos/${process.env.GITHUB_USERNAME}/${process.env.REPO_NAME}/contents/${path}`;

  try {
    // Check if file exists
    const existing = await axios.get(url, {
      headers: {
        Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      },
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
      {
        headers: {
          Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
        },
      }
    );

  } catch (error) {
    // If not exists → create
    await axios.put(
      url,
      {
        message,
        content: Buffer.from(content).toString("base64"),
      },
      {
        headers: {
          Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
        },
      }
    );
  }
}
