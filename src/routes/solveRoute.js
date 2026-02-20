import express, { response } from "express";
import { generateSolution } from "../services/aiService.js";
import { commitFile } from "../services/githubService.js";

const router = express.Router();

router.post("/", async (req, res) => {
  try {
    const { title, difficulty, problem, language } = req.body;

    const solution = await generateSolution(problem, language);

    const folder = difficulty.toLowerCase();
    const filePath = `${folder}/${title.replace(/\s+/g, "-").toLowerCase()}.md`;

    await commitFile(
      filePath,
      solution,
      `Add solution for ${title}`
    );

    res.json({
      success: true,
      response:solution,
      message: "Solution generated and pushed to GitHub",
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
