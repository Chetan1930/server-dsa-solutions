import "./config/env.js";   // MUST be first
import express from "express";
import cors from "cors";

import solveRoute from "./src/routes/solveRoute.js";

const app = express();

app.use(cors());

// app.use(cors({
//   origin: "http://localhost:5173"
// }));

app.use(express.json());

app.use("/api/v1/solve", solveRoute);

app.listen(process.env.PORT, () => {
  console.log(`Server running on port ${process.env.PORT}`);
});
