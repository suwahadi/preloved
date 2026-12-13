import { Scalar } from "@scalar/hono-api-reference";
import { basicAuth } from "hono/basic-auth";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { getEnv } from "./config/env";
import { AppError } from "./lib/errors";
import { createRouter } from "./lib/openapi";
import { enforceRateLimit, MINUTE } from "./lib/rate-limit";
import { loadSession } from "./middleware/auth";
import { handleError, handleNotFound } from "./middleware/error-handler";
import { requestContext } from "./middleware/request-context";
import { csrfProtection, securityHeaders } from "./middleware/security";
import { apiRoutes } from "./routes";

const API_PREFIX = "/api/v1";
const DEFAULT_BODY_LIMIT_BYTES = 1024 * 1024;
const uploadPathPattern =
  /\/(images(\/[^/]+)?|avatar|dispute|complete|messages\/images|disputes\/[^/]+\/messages)$/;

export function createApp() {
  const env = getEnv();
  const app = createRouter();

  app.use("*", requestContext);
  app.use("*", securityHeaders);
  app.use(
    "*",
    cors({
      origin: (origin) => (env.CORS_ORIGINS.includes(origin) ? origin : null),
      credentials: true,
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowHeaders: ["Content-Type", "X-CSRF-Token", "Idempotency-Key", "X-Request-Id", "Last-Event-ID"],
      exposeHeaders: ["X-Request-Id", "Retry-After"],
      maxAge: 600,
    }),
  );
  app.use(`${API_PREFIX}/*`, async (c, next) => {
    if (c.req.path !== `${API_PREFIX}/health` && c.req.method !== "OPTIONS" && !c.get("internalRequest")) {
      enforceRateLimit("api", c.get("clientIp"), getEnv().API_RATE_LIMIT_MAX, MINUTE);
    }
    await next();
  });
  app.use(`${API_PREFIX}/*`, async (c, next) => {
    const isUpload =
      uploadPathPattern.test(c.req.path) && (c.req.header("content-type") ?? "").startsWith("multipart/");
    const maxSize = isUpload
      ? Math.ceil(
          env.MEDIA_MAX_FILE_MB * 1024 * 1024 * Math.max(env.CHAT_MAX_IMAGES, env.DISPUTE_MAX_IMAGES, 1),
        ) +
        64 * 1024
      : DEFAULT_BODY_LIMIT_BYTES;
    return bodyLimit({
      maxSize,
      onError: () => {
        throw new AppError("FILE_TOO_LARGE", 413);
      },
    })(c, next);
  });
  app.use(`${API_PREFIX}/*`, csrfProtection);
  app.use(`${API_PREFIX}/*`, loadSession);

  app.route(API_PREFIX, apiRoutes);

  app.openAPIRegistry.registerComponent("securitySchemes", "cookieAuth", {
    type: "apiKey",
    in: "cookie",
    name: "sid",
  });

  app.doc31(`${API_PREFIX}/openapi.json`, {
    openapi: "3.1.0",
    info: {
      title: `${env.APP_NAME} API`,
      version: "1.0.0",
      description: "REST API marketplace fashion preloved. Semua timestamp memakai offset +07:00 (WIB).",
    },
    servers: [{ url: env.API_URL }],
  });

  if (env.OPENAPI_DOCS_BASIC_AUTH) {
    const [username = "", password = ""] = env.OPENAPI_DOCS_BASIC_AUTH.split(":");
    app.use(`${API_PREFIX}/docs`, basicAuth({ username, password }));
  } else if (env.APP_ENV === "production") {
    app.use(`${API_PREFIX}/docs`, async () => {
      throw new AppError("NOT_FOUND", 404);
    });
  }
  app.get(
    `${API_PREFIX}/docs`,
    Scalar({ url: `${API_PREFIX}/openapi.json`, pageTitle: `${env.APP_NAME} API` }),
  );

  app.notFound(handleNotFound);
  app.onError(handleError);
  return app;
}
