import OpenAI from "openai";

function getOpenAIClient(env) {
  const apiKey = env.OPENAI_API_KEY;

  if (!apiKey) {
    throw new Error("Missing OPENAI_API_KEY (OpenRouter key)");
  }

  return new OpenAI({
    apiKey,
    baseURL: "https://openrouter.ai/api/v1",
    defaultHeaders: {
      "HTTP-Referer": env.SITE_URL || "https://solve.chetanchauhan.fun",
      "X-Title": "DSA Server",
    },
  });
}

function getFreeAIClient(env) {
  const apiKey = env.FREEAI_API_KEY;

  if (!apiKey) {
    throw new Error("Set FREEAI_API_KEY");
  }

  return new OpenAI({
    baseURL: "https://www.freeai.com/api/v1",
    apiKey,
  });
}

const COMPLEXITY_CHECK_ATTEMPTS = 3;

function normalizeComplexityValue(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase();
}

function normalizeExplanation(value) {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ");
}

function buildConsensusKey(result) {
  return JSON.stringify({
    timeComplexity: normalizeComplexityValue(result.timeComplexity),
    spaceComplexity: normalizeComplexityValue(result.spaceComplexity),
  });
}

async function runComplexityAnalysisOnce(openai, code, language) {
  const response = await openai.chat.completions.create({
    model: "openai/gpt-4o",
    temperature: 0,
    max_tokens: 400,
    messages: [
      {
        role: "system",
        content:
          "You are a strict algorithm analysis expert. Analyze only the given code. The code language will be one of: javascript, python, cpp, java, typescript, go, rust. Return valid JSON only with keys: timeComplexity, spaceComplexity, explanation. Keep explanation brief. Do not guess different inputs or implementations. If helper functions are used, analyze exactly what is shown.",
      },
      {
        role: "user",
        content: `
Analyze the following ${language} code and determine its time complexity and space complexity.

Rules:
- Return valid JSON only.
- Use Big-O notation for both complexities.
- Be conservative and derive the result from the exact code shown.
- If exact complexity depends on an assumption, mention that assumption briefly in explanation.
- Do not provide alternative answers.

Code:
\`\`\`${language.toLowerCase()}
${code}
\`\`\`
`,
      },
    ],
    response_format: { type: "json_object" },
  });

  const parsed = JSON.parse(response.choices[0].message.content);

  return {
    timeComplexity: normalizeComplexityValue(parsed.timeComplexity),
    spaceComplexity: normalizeComplexityValue(parsed.spaceComplexity),
    explanation: normalizeExplanation(parsed.explanation),
  };
}

export async function generateSolution(env, problem, language) {
  const freeai = getFreeAIClient(env);
  const response = await freeai.chat.completions.create({
    model: "auto/coding:free",
    temperature: 0,
    messages: [
      {
        role: "system",
        content:
          "You are a strict DSA expert. Always follow the exact markdown format provided. Do not change headings. Do not assume a different problem. Answer only what is asked.",
      },
      {
        role: "user",
        content: `
Solve this problem in ${language}.

IMPORTANT:
- Do not rename the problem.
- Do not assume a different problem.
- Follow the exact markdown format below.

Format:

## Approach
<clear explanation>

## Code
\`\`\`${language.toLowerCase()}
<complete code>
\`\`\`

## Time Complexity
<big O>

## Space Complexity
<big O>

Problem:
${problem}
`,
      },
    ],
  });

  return response.choices[0].message.content;
}

export async function analyzeComplexity(env, code, language = "code") {
  const openai = getOpenAIClient(env);
  const attempts = await Promise.all(
    Array.from({ length: COMPLEXITY_CHECK_ATTEMPTS }, () =>
      runComplexityAnalysisOnce(openai, code, language)
    )
  );

  const groupedResults = new Map();

  for (const attempt of attempts) {
    const key = buildConsensusKey(attempt);
    const existingGroup = groupedResults.get(key);

    if (existingGroup) {
      existingGroup.count += 1;
      existingGroup.explanations.push(attempt.explanation);
      continue;
    }

    groupedResults.set(key, {
      count: 1,
      result: attempt,
      explanations: [attempt.explanation],
    });
  }

  const consensus = [...groupedResults.values()].sort((left, right) => {
    if (right.count !== left.count) {
      return right.count - left.count;
    }

    return left.result.explanation.length - right.result.explanation.length;
  })[0];

  return {
    ...consensus.result,
    explanation: consensus.explanations[0],
    verificationChecks: COMPLEXITY_CHECK_ATTEMPTS,
    agreementCount: consensus.count,
  };
}
