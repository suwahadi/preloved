import { createMiddleware } from "hono/factory";
import { readCookie, SESSION_COOKIE, setSessionCookie } from "../lib/cookies";
import { AppError, unauthenticated } from "../lib/errors";
import { sessionTtlMs, validateSessionToken } from "../modules/auth/session-store";
import { pendingConsentDocuments } from "../modules/legal/service";
import type { AppEnv, AuthedEnv } from "../types";

export const loadSession = createMiddleware<AppEnv>(async (c, next) => {
  const token = readCookie(c, SESSION_COOKIE);
  if (token) {
    const validated = await validateSessionToken(token);
    if (validated) {
      c.set("user", validated.user);
      c.set("session", validated.session);
      if (validated.renewed) {
        setSessionCookie(c, token, Math.floor(sessionTtlMs() / 1000));
      }
    }
  }
  await next();
});

export const requireUser = createMiddleware<AuthedEnv>(async (c, next) => {
  if (!c.get("user") || !c.get("session")) throw unauthenticated();
  await next();
});

export const requireVerified = createMiddleware<AuthedEnv>(async (c, next) => {
  const user = c.get("user");
  if (!user || !c.get("session")) throw unauthenticated();
  if (!user.emailVerifiedAt) throw new AppError("EMAIL_NOT_VERIFIED", 403);
  await next();
});

export const requireConsent = createMiddleware<AuthedEnv>(async (c, next) => {
  const user = c.get("user");
  if (!user || !c.get("session")) throw unauthenticated();
  if (!user.ageConfirmedAt || (await pendingConsentDocuments(user.id)).length > 0) {
    throw new AppError("CONSENT_REQUIRED", 403);
  }
  await next();
});

export const requireAdmin = createMiddleware<AuthedEnv>(async (c, next) => {
  const user = c.get("user");
  if (!user || !c.get("session")) throw unauthenticated();
  if (user.role !== "admin") throw new AppError("FORBIDDEN", 403);
  await next();
});
