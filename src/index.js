import { Hono } from "hono";
import { cors } from "hono/cors";
import solveRoute from "./routes/solveRoute.js";

const DEFAULT_CORS_ORIGINS =
  "http://localhost:5173,http://localhost:8083,http://localhost:8081,http://localhost:8787,https://solve.chetan71.com";

const app = new Hono();

app.use("*", async (c, next) => {
  try {
    return await cors({
      origin: (origin, ctx) => {
        const allowed = String(ctx.env.CORS_ORIGINS || DEFAULT_CORS_ORIGINS)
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
    })(c, next);
  } catch (error) {
    console.error(
      JSON.stringify({
        name: error?.name,
        message: error?.message,
      })
    );
    return c.json(
      {
        success: false,
        message: error?.message || "CORS handling failed",
      },
      500
    );
  }
});

app.get("/", (c) => {
  try {
    return c.text("Chetan's DSA Server is running 🚀");
  } catch (error) {
    return c.json(
      {
        success: false,
        message: error?.message || "Health check failed",
      },
      500
    );
  }
});

app.route("/api/v1/solve", solveRoute);

app.notFound((c) => {
  try {
    return c.json({ success: false, message: "Not found" }, 404);
  } catch (error) {
    return c.json(
      {
        success: false,
        message: error?.message || "Not found",
      },
      404
    );
  }
});

app.onError((error, c) => {
  try {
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

    console.error(
      JSON.stringify({
        name: error?.name,
        message: error?.message,
      })
    );
    return c.json(
      {
        success: false,
        message: error?.message || "Internal server error",
      },
      500
    );
  } catch (handlerError) {
    return c.json(
      {
        success: false,
        message: handlerError?.message || "Internal server error",
      },
      500
    );
  }
});

export default app;
