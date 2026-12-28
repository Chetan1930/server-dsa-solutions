# DSA Solutions Server

Cloudflare Worker API for the DSA Solver app. It generates problem solutions, analyzes time and space complexity, and commits generated solutions to GitHub.

- Production API: [https://dsa-solutions-server.devilmafia71.workers.dev](https://dsa-solutions-server.devilmafia71.workers.dev)
- Frontend: [https://solve.chetan71.com](https://solve.chetan71.com)
- Solutions repo: [chetan1930/DSA-solutions](https://github.com/chetan1930/DSA-solutions)

## Features

- Solve a DSA problem in JavaScript, Python, C++, Java, TypeScript, Go, or Rust
- Analyze code complexity with 3 verification checks
- Save each generated solution as a markdown file in GitHub
- Use OpenRouter as the default AI provider, with FreeAI as fallback
- Return JSON error messages from every API route

## Stack

- Cloudflare Workers
- Hono
- OpenAI-compatible clients for OpenRouter and FreeAI
- GitHub Contents API

## Setup

```bash
npm install
```

Create a `.dev.vars` file in the project root. Wrangler loads secrets from `.dev.vars` during local development. If `.dev.vars` exists, `.env` is ignored.

```bash
OPENAI_API_KEY=your_openrouter_key
FREEAI_API_KEY=your_freeai_key
GITHUB_TOKEN=your_github_token
```

| Variable | Purpose |
| --- | --- |
| `OPENAI_API_KEY` | OpenRouter API key. Used first for solve and complexity. |
| `FREEAI_API_KEY` | FreeAI API key. Used if OpenRouter fails, times out, or returns an empty response. |
| `GITHUB_TOKEN` | GitHub token with access to `chetan1930/DSA-solutions`. |

Non-secret config lives in `wrangler.jsonc`:

- `GITHUB_USERNAME`
- `REPO_NAME`
- `SITE_URL`
- `CORS_ORIGINS`
- `ENVIRONMENT`

## Local development

```bash
npm run dev
```

The Worker starts at [http://localhost:8787](http://localhost:8787).

Health check:

```bash
curl http://localhost:8787/
```

## API

All error responses use this shape:

```json
{
  "success": false,
  "message": "Human-readable error"
}
```

### `GET /`

Returns a plain-text health check.

### `POST /api/v1/solve`

Generates a solution and commits it to GitHub.

```bash
curl -X POST http://localhost:8787/api/v1/solve \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Two Sum",
    "difficulty": "easy",
    "language": "python",
    "problem": "Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target."
  }'
```

Required fields:

- `title`
- `difficulty`: `easy`, `medium`, or `hard`
- `language`: `javascript`, `python`, `cpp`, `java`, `typescript`, `go`, or `rust`
- `problem`

Successful response:

```json
{
  "success": true,
  "response": "## Approach\n...",
  "filePath": "easy/two-sum.md",
  "message": "Solution generated"
}
```

The solution markdown uses this format:

```md
## Approach
...

## Code
```python
...
```

## Time Complexity
O(...)

## Space Complexity
O(...)
```

### `POST /api/v1/solve/complexity`

Analyzes time and space complexity. JSON is preferred:

```bash
curl -X POST http://localhost:8787/api/v1/solve/complexity \
  -H "Content-Type: application/json" \
  -d '{
    "language": "python",
    "code": "def add(a, b):\n    return a + b\n"
  }'
```

You can also send `text/plain` and pass the language in the query string:

```bash
curl -X POST "http://localhost:8787/api/v1/solve/complexity?language=cpp" \
  -H "Content-Type: text/plain" \
  --data-raw "int add(int a, int b) { return a + b; }"
```

Successful response:

```json
{
  "success": true,
  "inputLanguage": "python",
  "timeComplexity": "O(1)",
  "spaceComplexity": "O(1)",
  "explanation": "...",
  "verificationChecks": 3,
  "agreementCount": 3
}
```

## AI providers

Solve and complexity both try providers in this order:

1. OpenRouter
   - Solve model: `meta-llama/llama-3.1-8b-instruct`
   - Complexity model: `openai/gpt-4o`
2. FreeAI
   - Model: `auto/coding:free`

If the first provider fails, the Worker automatically tries the second one. If both fail, the API returns the combined error message.

## Deploy

Log in to the Cloudflare account that owns `dsa-solutions-server`, then deploy:

```bash
npx wrangler login
npx wrangler secret put OPENAI_API_KEY
npx wrangler secret put FREEAI_API_KEY
npx wrangler secret put GITHUB_TOKEN
npm run deploy
```

Production URL:

```text
https://dsa-solutions-server.devilmafia71.workers.dev
```

Watch live logs:

```bash
npm run tail
```

## Project layout

```text
src/index.js                 Worker entry, CORS, and global error handling
src/routes/solveRoute.js     Solve and complexity routes
src/services/aiService.js    OpenRouter/FreeAI calls and fallback
src/services/githubService.js GitHub commit helper
wrangler.jsonc               Worker name, vars, and compatibility settings
.dev.vars                    Local secrets (not committed)
```

## Limits

- Problem statements: 30,000 characters
- Complexity code input: 50,000 characters
- Supported languages: JavaScript, Python, C++, Java, TypeScript, Go, Rust
