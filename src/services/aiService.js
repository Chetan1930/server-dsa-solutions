import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.GROQ_API_KEY,
  baseURL: "https://api.groq.com/openai/v1",
});
export async function generateSolution(problem, language) {
  const response = await openai.chat.completions.create({
    model: "llama-3.1-8b-instant", 
    messages: [
      {
        role: "system",
        content:
          "You are a strict DSA expert. Always follow the exact markdown format provided. Do not change headings. Do not assume a different problem. Answer only what is asked."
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
  console.log("bs response aane hi wala h ")
  console.log(response.choices[0].message.content)
  return response.choices[0].message.content;
}

console.log("Function execution complete successfully !!")