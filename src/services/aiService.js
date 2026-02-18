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


// import { GoogleGenerativeAI } from "@google/generative-ai";

// const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

// export async function generateSolution(problem, language) {
//   const model = genAI.getGenerativeModel({
//     model: "gemini-2.0-flash",
//   });

//   const prompt = `
// You are a DSA expert. Provide optimal solution.

// Return in this format:

// ## Approach
// ...

// ## Code
// ...

// ## Time Complexity
// ...

// ## Space Complexity
// ...

// Problem:
// ${problem}

// Language:
// ${language}
// `;

//   const result = await model.generateContent({
//     contents: [
//       {
//         parts: [{ text: prompt }],
//       },
//     ],
//   });

//   return result.response.text();
// }
