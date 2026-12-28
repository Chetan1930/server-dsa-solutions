import OpenAI from "openai";

const COMPLEXITY_CHECK_ATTEMPTS = 3;
const OPENROUTER_TIMEOUT_MS = 20000;
const FREEAI_TIMEOUT_MS = 45000;

function getOpenRouterClient(env) {
  const apiKey = env.OPENAI_API_KEY;

  if (!apiKey) {
    throw new Error("Missing OPENAI_API_KEY (OpenRouter key)");
  }

  return new OpenAI({
    apiKey,
    baseURL: "https://openrouter.ai/api/v1",
    timeout: OPENROUTER_TIMEOUT_MS,
    maxRetries: 0,
    defaultHeaders: {
      "HTTP-Referer": env.SITE_URL || "https://solve.chetan71.com",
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
    timeout: FREEAI_TIMEOUT_MS,
    maxRetries: 0,
  });
}

function getProviders(env) {
  const providers = [];

  try {
    providers.push({
      name: "openrouter",
      client: getOpenRouterClient(env),
      solveModel: "meta-llama/llama-3.1-8b-instruct",
      complexityModel: "openai/gpt-4o",
    });
  } catch (error) {
    console.error(
      JSON.stringify({
        provider: "openrouter",
        message: error?.message,
      })
    );
  }

  try {
    providers.push({
      name: "freeai",
      client: getFreeAIClient(env),
      solveModel: "auto/coding:free",
      complexityModel: "auto/coding:free",
    });
  } catch (error) {
    console.error(
      JSON.stringify({
        provider: "freeai",
        message: error?.message,
      })
    );
  }

  if (providers.length === 0) {
    throw new Error("No AI provider keys are configured");
  }

  return providers;
}

function getMessageContent(response) {
  const content = response?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new Error("AI provider returned an empty response");
  }
  return content;
}

async function createCompletion(provider, payload) {
  try {
    const response = await provider.client.chat.completions.create({
      model: payload.model,
      temperature: payload.temperature,
      max_tokens: payload.max_tokens,
      messages: payload.messages,
      response_format: payload.response_format,
    });

    return getMessageContent(response);
  } catch (error) {
    const wrapped = new Error(
      `${provider.name} request failed: ${error?.message || "Unknown AI error"}`
    );
    wrapped.status = error?.status;
    wrapped.code = error?.code;
    throw wrapped;
  }
}

async function withProviderFallback(env, runForProvider) {
  const providers = getProviders(env);
  const errors = [];

  for (const provider of providers) {
    try {
      return await runForProvider(provider);
    } catch (error) {
      errors.push(`${provider.name}: ${error?.message || "Unknown error"}`);
      console.error(
        JSON.stringify({
          provider: provider.name,
          message: error?.message,
          status: error?.status,
        })
      );
    }
  }

  throw new Error(`All AI providers failed. ${errors.join(" | ")}`);
}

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

async function runComplexityAnalysisOnce(provider, code, language) {
  const content = await createCompletion(provider, {
    model: provider.complexityModel,
    temperature: 0,
    max_tokens: 400,
    response_format: { type: "json_object" },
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
  });

  let parsed;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error(`${provider.name} returned invalid complexity JSON`);
  }

  return {
    timeComplexity: normalizeComplexityValue(parsed.timeComplexity),
    spaceComplexity: normalizeComplexityValue(parsed.spaceComplexity),
    explanation: normalizeExplanation(parsed.explanation),
  };
}

function pickConsensus(attempts) {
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

  if (!consensus) {
    throw new Error("Complexity analysis produced no usable result");
  }

  return {
    ...consensus.result,
    explanation: consensus.explanations[0],
    verificationChecks: attempts.length,
    agreementCount: consensus.count,
  };
}

async function runComplexityWithProvider(provider, code, language) {
  const settled = await Promise.allSettled(
    Array.from({ length: COMPLEXITY_CHECK_ATTEMPTS }, () =>
      runComplexityAnalysisOnce(provider, code, language)
    )
  );

  const attempts = settled
    .filter((result) => result.status === "fulfilled")
    .map((result) => result.value);

  if (attempts.length === 0) {
    const firstError = settled.find((result) => result.status === "rejected");
    throw firstError?.reason || new Error(`${provider.name} complexity checks failed`);
  }

  return pickConsensus(attempts);
}

export async function generateSolution(env, problem, language) {
  try {
    return await withProviderFallback(env, (provider) =>
      createCompletion(provider, {
        model: provider.solveModel,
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
      })
    );
  } catch (error) {
    throw new Error(error?.message || "Failed to generate solution");
  }
}

export async function analyzeComplexity(env, code, language = "code") {
  try {
    return await withProviderFallback(env, (provider) =>
      runComplexityWithProvider(provider, code, language)
    );
  } catch (error) {
    throw new Error(error?.message || "Failed to analyze complexity");
  }
}
