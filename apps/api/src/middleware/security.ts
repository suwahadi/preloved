import { createMiddleware } from "hono/factory";
import { getEnv } from "../config/env";
import { CSRF_COOKIE, readCookie } from "../lib/cookies";
import { constantTimeEqual } from "../lib/crypto";
import { AppError } from "../lib/errors";
import type { AppEnv } from "../types";

export const securityHeaders = createMiddleware<AppEnv>(async (c, next) => {
  await next();
  const env = getEnv();
  if (env.APP_ENV === "production" || env.APP_ENV === "staging") {
    c.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  if (env.APP_ENV === "staging") {
    c.header("X-Robots-Tag", "noindex, nofollow");
  }
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "strict-origin-when-cross-origin");
  c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  c.header("X-Frame-Options", "DENY");
  if (!c.res.headers.has("Cache-Control") || c.res.headers.has("Set-Cookie")) {
    c.header("Cache-Control", "private, no-store");
  }
  if (!c.req.path.endsWith("/docs") && !c.res.headers.has("Content-Security-Policy")) {
    c.header("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
  }
});

const unsafeMethods = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const csrfExemptPaths = new Set(["/api/v1/webhooks/midtrans"]);

function originOf(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    return new URL(value).origin;
  } catch {
    return undefined;
  }
}

export const csrfProtection = createMiddleware<AppEnv>(async (c, next) => {
  if (!unsafeMethods.has(c.req.method) || csrfExemptPaths.has(c.req.path)) {
    await next();
    return;
  }
  const env = getEnv();
  const origin = originOf(c.req.header("origin")) ?? originOf(c.req.header("referer"));
  if (!origin || !env.CORS_ORIGINS.includes(origin)) {
    throw new AppError("ORIGIN_NOT_ALLOWED", 403);
  }
  const headerToken = c.req.header("x-csrf-token");
  const cookieToken = readCookie(c, CSRF_COOKIE);
  if (!headerToken || !cookieToken || !constantTimeEqual(headerToken, cookieToken)) {
    throw new AppError("CSRF_INVALID", 403);
  }
  await next();
});
