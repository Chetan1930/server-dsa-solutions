import express from "express";
import { analyzeComplexity, generateSolution } from "../services/aiService.js";
import { commitFile } from "../services/githubService.js";

const router = express.Router();

const SUPPORTED_LANGUAGES = {
  javascript: "javascript",
  js: "javascript",
  python: "python",
  py: "python",
  cpp: "cpp",
  "c++": "cpp",
  java: "java",
  typescript: "typescript",
  ts: "typescript",
  go: "go",
  golang: "go",
  rust: "rust",
  rs: "rust",
};

function normalizeLanguage(language) {
  if (!language || typeof language !== "string") {
    return null;
  }

  return SUPPORTED_LANGUAGES[language.trim().toLowerCase()] || null;
}

router.post("/", async (req, res) => {
  try {
    const { title, difficulty, problem, language } = req.body;
    const normalizedLanguage = normalizeLanguage(language);

    if (!title || !difficulty || !problem || !normalizedLanguage) {
      return res.status(400).json({
        success: false,
        message:
          "title, difficulty, problem, and a supported language are required.",
      });
    }

    const solution = await generateSolution(problem, normalizedLanguage);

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
      message: "Solution generated",
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post("/complexity", express.text({ type: "text/plain" }), async (req, res) => {
  try {
    const isPlainText = typeof req.body === "string";
    const code = isPlainText ? req.body : req.body?.code;
    const languageInput = isPlainText ? req.query.language : req.body?.language;

    if (!code || typeof code !== "string" || !code.trim()) {
      return res.status(400).json({
        success: false,
        message: "Code input is required",
      });
    }

    const normalizedLanguage = normalizeLanguage(languageInput);

    if (!normalizedLanguage) {
      return res.status(400).json({
        success: false,
        message:
          "Supported languages are javascript, python, cpp, java, typescript, go, and rust. For text/plain requests, pass language in the query string like ?language=cpp",
      });
    }

    const analysis = await analyzeComplexity(code, normalizedLanguage);

    res.json({
      success: true,
      inputLanguage: normalizedLanguage,
      timeComplexity: analysis.timeComplexity,
      spaceComplexity: analysis.spaceComplexity,
      explanation: analysis.explanation,
      verificationChecks: analysis.verificationChecks,
      agreementCount: analysis.agreementCount,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
