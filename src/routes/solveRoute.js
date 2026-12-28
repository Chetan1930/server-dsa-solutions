import { Hono } from "hono";
import { analyzeComplexity, generateSolution } from "../services/aiService.js";
import { commitFile } from "../services/githubService.js";

const router = new Hono();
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

function getErrorMessage(error, fallback) {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  if (typeof error === "string" && error.trim()) {
    return error;
  }

  return fallback;
}

function serverError(c, error, fallback = "Request failed") {
  console.error(
    JSON.stringify({
      name: error?.name,
      message: error?.message,
      status: error?.status,
      code: error?.code,
    })
  );

  if (error?.status === 402) {
    return c.json(
      {
        success: false,
        message: "Complexity analysis is temporarily unavailable.",
      },
      503
    );
  }

  return c.json(
    {
      success: false,
      message: getErrorMessage(error, fallback),
    },
    500
  );
}

router.post("/", async (c) => {
  try {
    const { title, difficulty, problem, language } = await c.req.json();
    const normalizedLanguage = normalizeLanguage(language);
    const normalizedDifficulty = normalizeDifficulty(difficulty);
    const safeTitle = toGitHubSafeSlug(title);
    const normalizedProblem = typeof problem === "string" ? problem.trim() : "";

    if (!safeTitle || !normalizedDifficulty || !normalizedProblem || !normalizedLanguage) {
      return c.json(
        {
          success: false,
          message:
            "title, difficulty (easy|medium|hard), problem, and a supported language are required.",
        },
        400
      );
    }

    if (normalizedProblem.length > MAX_PROBLEM_LENGTH) {
      return c.json(
        {
          success: false,
          message: `Problem statement is too large. Max ${MAX_PROBLEM_LENGTH} characters.`,
        },
        413
      );
    }

    let solution;
    try {
      solution = await generateSolution(
        c.env,
        normalizedProblem,
        normalizedLanguage
      );
    } catch (error) {
      return serverError(c, error, "Failed to generate solution");
    }

    if (!solution || typeof solution !== "string" || !solution.trim()) {
      return c.json(
        {
          success: false,
          message: "AI provider returned an empty solution",
        },
        502
      );
    }

    const filePath = `${normalizedDifficulty}/${safeTitle}.md`;

    try {
      await commitFile(c.env, filePath, solution, `Add solution for ${title}`);
    } catch (error) {
      return serverError(c, error, "Failed to save solution to GitHub");
    }

    return c.json({
      success: true,
      response: solution,
      filePath,
      message: "Solution generated",
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw error;
    }

    return serverError(c, error, "Failed to solve problem");
  }
});

router.post("/complexity", async (c) => {
  try {
    const contentType = c.req.header("content-type") || "";
    const isPlainText = contentType.includes("text/plain");
    let code;
    let languageInput;

    if (isPlainText) {
      code = await c.req.text();
      languageInput = c.req.query("language");
    } else {
      const body = await c.req.json();
      code = body?.code;
      languageInput = body?.language;
    }

    const normalizedCode = typeof code === "string" ? code.trim() : "";

    if (!normalizedCode) {
      return c.json(
        {
          success: false,
          message: "Code input is required",
        },
        400
      );
    }

    if (normalizedCode.length > MAX_CODE_LENGTH) {
      return c.json(
        {
          success: false,
          message: `Code input is too large. Max ${MAX_CODE_LENGTH} characters.`,
        },
        413
      );
    }

    const normalizedLanguage = normalizeLanguage(languageInput);

    if (!normalizedLanguage) {
      return c.json(
        {
          success: false,
          message:
            "Supported languages are javascript, python, cpp, java, typescript, go, and rust. For text/plain requests, pass language in the query string like ?language=cpp",
        },
        400
      );
    }

    let analysis;
    try {
      analysis = await analyzeComplexity(
        c.env,
        normalizedCode,
        normalizedLanguage
      );
    } catch (error) {
      return serverError(c, error, "Failed to analyze complexity");
    }

    if (!analysis?.timeComplexity || !analysis?.spaceComplexity) {
      return c.json(
        {
          success: false,
          message: "Complexity analysis returned an incomplete result",
        },
        502
      );
    }

    return c.json({
      success: true,
      inputLanguage: normalizedLanguage,
      timeComplexity: analysis.timeComplexity,
      spaceComplexity: analysis.spaceComplexity,
      explanation: analysis.explanation,
      verificationChecks: analysis.verificationChecks,
      agreementCount: analysis.agreementCount,
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw error;
    }

    return serverError(c, error, "Failed to analyze complexity");
  }
});

export default router;
