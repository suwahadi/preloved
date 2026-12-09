import { createRoute } from "@hono/zod-openapi";
import { getEnv } from "../../config/env";
import {
  CSRF_COOKIE,
  clearOAuthCookie,
  clearSessionCookie,
  OAUTH_COOKIE,
  readCookie,
  setCsrfCookie,
  setOAuthCookie,
  setSessionCookie,
} from "../../lib/cookies";
import { randomToken } from "../../lib/crypto";
import { AppError } from "../../lib/errors";
import { logger } from "../../lib/logger";
import {
  cookieAuth,
  createRouter,
  dataEnvelope,
  errorResponses,
  jsonContent,
  OkSchema,
} from "../../lib/openapi";
import { requireUser } from "../../middleware/auth";
import { buildMe, MeSchema } from "../users/presenter";
import { buildGoogleAuthorization, getGoogleProvider, readOAuthState } from "./google";
import { requestMeta } from "./request-meta";
import {
  CsrfResponseSchema,
  ForgotPasswordBodySchema,
  GoogleCallbackQuerySchema,
  GoogleStartQuerySchema,
  LoginBodySchema,
  RegisterBodySchema,
  ResendVerificationBodySchema,
  ResetPasswordBodySchema,
  TokenBodySchema,
  VerifyEmailResultSchema,
} from "./schemas";
import * as authService from "./service";
import { revokeSession, sessionTtlMs } from "./session-store";

const MeEnvelope = dataEnvelope(MeSchema);

const tags = ["Auth"];

export const authRoutes = createRouter()
  .openapi(
    createRoute({
      method: "post",
      path: "/auth/register",
      tags,
      request: { body: { content: { "application/json": { schema: RegisterBodySchema } }, required: true } },
      responses: { 201: jsonContent(MeEnvelope, "Akun dibuat"), ...errorResponses },
    }),
    async (c) => {
      const body = c.req.valid("json");
      const result = await authService.register(body, requestMeta(c));
      setSessionCookie(c, result.sessionToken, Math.floor(sessionTtlMs() / 1000));
      c.set("user", result.user);
      return c.json({ data: await buildMe(result.user) }, 201);
    },
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/auth/login",
      tags,
      request: { body: { content: { "application/json": { schema: LoginBodySchema } }, required: true } },
      responses: { 200: jsonContent(MeEnvelope, "Berhasil masuk"), ...errorResponses },
    }),
    async (c) => {
      const result = await authService.login(c.req.valid("json"), requestMeta(c));
      setSessionCookie(c, result.sessionToken, Math.floor(sessionTtlMs() / 1000));
      c.set("user", result.user);
      return c.json({ data: await buildMe(result.user) }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/auth/logout",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      responses: { 200: jsonContent(OkSchema, "Berhasil keluar"), ...errorResponses },
    }),
    async (c) => {
      await revokeSession(c.var.session.id);
      clearSessionCookie(c);
      return c.json({ data: { ok: true as const } }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/auth/csrf",
      tags,
      responses: { 200: jsonContent(CsrfResponseSchema, "Token CSRF") },
    }),
    (c) => {
      const existing = readCookie(c, CSRF_COOKIE);
      const token = existing && existing.length >= 32 ? existing : randomToken(32);
      setCsrfCookie(c, token);
      c.header("Cache-Control", "private, no-store");
      return c.json({ data: { csrf_token: token } }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/auth/verify-email",
      tags,
      request: { body: { content: { "application/json": { schema: TokenBodySchema } }, required: true } },
      responses: { 200: jsonContent(VerifyEmailResultSchema, "Email terverifikasi"), ...errorResponses },
    }),
    async (c) => {
      const result = await authService.verifyEmail(c.req.valid("json").token);
      return c.json({ data: { ok: true as const, next: result.next } }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/auth/resend-verification",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      request: {
        body: { content: { "application/json": { schema: ResendVerificationBodySchema } }, required: false },
      },
      responses: { 200: jsonContent(OkSchema, "Email verifikasi dikirim ulang"), ...errorResponses },
    }),
    async (c) => {
      await authService.resendVerification(c.var.user, c.var.clientIp, c.req.valid("json").next);
      return c.json({ data: { ok: true as const } }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/auth/forgot-password",
      tags,
      request: {
        body: { content: { "application/json": { schema: ForgotPasswordBodySchema } }, required: true },
      },
      responses: { 200: jsonContent(OkSchema, "Jika email terdaftar, tautan dikirim"), ...errorResponses },
    }),
    async (c) => {
      await authService.forgotPassword(c.req.valid("json"), requestMeta(c));
      return c.json({ data: { ok: true as const } }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/auth/reset-password",
      tags,
      request: {
        body: { content: { "application/json": { schema: ResetPasswordBodySchema } }, required: true },
      },
      responses: { 200: jsonContent(OkSchema, "Password diganti"), ...errorResponses },
    }),
    async (c) => {
      await authService.resetPassword(c.req.valid("json"));
      clearSessionCookie(c);
      return c.json({ data: { ok: true as const } }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/auth/google/start",
      tags,
      request: { query: GoogleStartQuerySchema },
      responses: { 302: { description: "Redirect ke Google" }, ...errorResponses },
    }),
    (c) => {
      const { url, sealedState } = buildGoogleAuthorization(c.req.valid("query").next);
      setOAuthCookie(c, sealedState);
      return c.redirect(url, 302);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/auth/google/callback",
      tags,
      request: { query: GoogleCallbackQuerySchema },
      responses: { 302: { description: "Redirect ke web" } },
    }),
    async (c) => {
      const env = getEnv();
      const query = c.req.valid("query");
      const completeUrl = new URL("/auth/google/complete", env.APP_URL);
      const state = readOAuthState(readCookie(c, OAUTH_COOKIE), query.state);
      clearOAuthCookie(c);
      if (!state || !query.code || query.error) {
        completeUrl.searchParams.set("error", "OAUTH_FAILED");
        return c.redirect(completeUrl.toString(), 302);
      }
      try {
        const profile = await getGoogleProvider().exchangeCode({
          code: query.code,
          verifier: state.verifier,
          nonce: state.nonce,
        });
        const result = await authService.loginWithGoogle(profile, requestMeta(c));
        setSessionCookie(c, result.sessionToken, Math.floor(sessionTtlMs() / 1000));
        completeUrl.searchParams.set("next", state.next);
        if (result.created) completeUrl.searchParams.set("new", "1");
      } catch (error) {
        const code = error instanceof AppError ? error.code : "OAUTH_FAILED";
        logger.security("google_login_failed", { code });
        completeUrl.searchParams.set("error", code);
      }
      return c.redirect(completeUrl.toString(), 302);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/auth/me",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      responses: { 200: jsonContent(MeEnvelope, "User saat ini"), ...errorResponses },
    }),
    async (c) => {
      c.header("Cache-Control", "private, no-store");
      return c.json({ data: await buildMe(c.var.user) }, 200);
    },
  );
