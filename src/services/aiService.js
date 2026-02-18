import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export async function generateSolution(problem, language) {
  const response = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      {
        role: "system",
        content: "You are a DSA expert. Provide optimal solution with explanation and complexity."
      },
      {
        role: "user",
        content: `
Solve this problem in ${language}.

Return output in this format:

## Approach
...

## Code
...

## Time Complexity
...

## Space Complexity
...

Problem:
${problem}
`
      }
    ],
  });

  return response.choices[0].message.content;
}
