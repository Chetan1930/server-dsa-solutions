import "./config/env.js";   // MUST be first
import express from "express";
import cors from "cors";

import solveRoute from "./src/routes/solveRoute.js";

const app = express();
const allowedOrigins = (
  process.env.CORS_ORIGINS ||
  "http://localhost:5173,http://localhost:8080,http://localhost:8081,https://solve.chetanchauhan.fun"
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    // Allow non-browser requests and approved frontend origins.
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error(`CORS blocked for origin: ${origin}`));
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: true,
}));

app.use(express.json());

app.get("/", (req, res) => { res.send("Chetan's DSA Server is running 🚀"); });

app.use("/api/v1/solve", solveRoute);

app.use((error, req, res, next) => {
  if (error instanceof SyntaxError && "body" in error) {
    return res.status(400).json({
      success: false,
      message:
        "Invalid JSON body. If you are pasting multiline code, either escape newlines in JSON or send the request as text/plain with ?language=cpp",
    });
  }

  next(error);
});

app.listen(process.env.PORT, () => {
  console.log(`Server running on port ${process.env.PORT}`);
});
