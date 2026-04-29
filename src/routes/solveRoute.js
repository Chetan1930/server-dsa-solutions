import express from "express";
import { analyzeComplexity, generateSolution } from "../services/aiService.js";
import { commitFile } from "../services/githubService.js";

const router = express.Router();
const MAX_PROBLEM_LENGTH = 30000;
const MAX_CODE_LENGTH = 50000;
const ALLOWED_DIFFICULTIES = new Set(["easy", "medium", "hard"]);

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

function normalizeDifficulty(difficulty) {
  if (!difficulty || typeof difficulty !== "string") {
    return null;
  }

  const normalized = difficulty.trim().toLowerCase();
  return ALLOWED_DIFFICULTIES.has(normalized) ? normalized : null;
}

function toGitHubSafeSlug(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function respondWithServerError(res, error) {
  const isProduction = process.env.NODE_ENV === "production";
  const message = isProduction ? "Internal server error" : error.message;
  return res.status(500).json({ success: false, message });
}

router.post("/", async (req, res) => {
  try {
    const { title, difficulty, problem, language } = req.body;
    const normalizedLanguage = normalizeLanguage(language);
    const normalizedDifficulty = normalizeDifficulty(difficulty);
    const safeTitle = toGitHubSafeSlug(title);
    const normalizedProblem = typeof problem === "string" ? problem.trim() : "";

    if (!safeTitle || !normalizedDifficulty || !normalizedProblem || !normalizedLanguage) {
      return res.status(400).json({
        success: false,
        message:
          "title, difficulty (easy|medium|hard), problem, and a supported language are required.",
      });
    }

    if (normalizedProblem.length > MAX_PROBLEM_LENGTH) {
      return res.status(413).json({
        success: false,
        message: `Problem statement is too large. Max ${MAX_PROBLEM_LENGTH} characters.`,
      });
    }

    const solution = await generateSolution(normalizedProblem, normalizedLanguage);

    const filePath = `${normalizedDifficulty}/${safeTitle}.md`;

    await commitFile(
      filePath,
      solution,
      `Add solution for ${title}`
    );

    res.json({
      success: true,
      response: solution,
      filePath,
      message: "Solution generated",
    });
  } catch (error) {
    return respondWithServerError(res, error);
  }
});

router.post("/complexity", express.text({ type: "text/plain" }), async (req, res) => {
  try {
    const isPlainText = typeof req.body === "string";
    const code = isPlainText ? req.body : req.body?.code;
    const languageInput = isPlainText ? req.query.language : req.body?.language;
    const normalizedCode = typeof code === "string" ? code.trim() : "";

    if (!normalizedCode) {
      return res.status(400).json({
        success: false,
        message: "Code input is required",
      });
    }

    if (normalizedCode.length > MAX_CODE_LENGTH) {
      return res.status(413).json({
        success: false,
        message: `Code input is too large. Max ${MAX_CODE_LENGTH} characters.`,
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

    const analysis = await analyzeComplexity(normalizedCode, normalizedLanguage);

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
    return respondWithServerError(res, error);
  }
});

export default router;
