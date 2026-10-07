import { Hono } from "hono";
import { cors } from "hono/cors";
import solveRoute from "./routes/solveRoute.js";

const DEFAULT_CORS_ORIGINS =
  "http://localhost:5173,http://localhost:8083,http://localhost:8081,http://localhost:8787,https://solve.chetanchauhan.fun";

const app = new Hono();

app.use(
  "*",
  cors({
    origin: (origin, c) => {
      const allowed = String(c.env.CORS_ORIGINS || DEFAULT_CORS_ORIGINS)
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean);

      if (!origin) {
        return allowed[0];
      }

      return allowed.includes(origin) ? origin : "";
    },
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  })
);

app.get("/", (c) => c.text("Chetan's DSA Server is running 🚀"));

app.route("/api/v1/solve", solveRoute);

app.notFound((c) =>
  c.json({ success: false, message: "Not found" }, 404)
);

app.onError((error, c) => {
  if (error instanceof SyntaxError) {
    return c.json(
      {
        success: false,
        message:
          "Invalid JSON body. If you are pasting multiline code, either escape newlines in JSON or send the request as text/plain with ?language=cpp",
      },
      400
    );
  }

  const isProduction = c.env.ENVIRONMENT === "production";
  console.error(
    JSON.stringify({
      name: error?.name,
      message: error?.message,
    })
  );
  return c.json(
    {
      success: false,
      message: isProduction ? "Internal server error" : error.message,
    },
    500
  );
});

export default app;
