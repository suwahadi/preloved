import { emailSchema, safeNextPath } from "@preloved/shared";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getEnv } from "../../config/env";
import { db } from "../../db/client";
import { oauthAccounts, sessions, users } from "../../db/schema";
import { appLink } from "../../lib/app-url";
import { runEffects, securityNoticeEffect } from "../../lib/effects";
import { queueEmail } from "../../lib/email/service";
import { AppError, conflict, tooManyRequests } from "../../lib/errors";
import { logger } from "../../lib/logger";
import { enforceRateLimit, HOUR } from "../../lib/rate-limit";
import { now } from "../../lib/time/clock";
import type { SessionUser } from "../../types";
import { getActiveConsentDocuments, recordConsents } from "../legal/service";
import {
  loginLockRemainingMs,
  loginRequiresCaptcha,
  recordLoginFailure,
  recordLoginSuccess,
} from "./login-throttle";
import {
  assertPasswordAllowed,
  burnPasswordVerification,
  hashPassword,
  verifyPassword,
} from "./password-policy";
import { createSession, hasSessionForDevice, revokeAllSessions, toSessionUser } from "./session-store";
import { consumeUserToken, invalidateUserTokens, issueUserToken } from "./tokens";
import { assertTurnstile } from "./turnstile";

export type RequestMeta = { ip: string; userAgent: string | undefined; deviceId: string };

export type AuthResult = { user: SessionUser; sessionToken: string; sessionId: string };

export async function findUserByEmail(email: string) {
  const [row] = await db
    .select()
    .from(users)
    .where(sql`lower(${users.email}) = ${email.toLowerCase()}`)
    .limit(1);
  return row ?? null;
}

function verificationPayload(next: string | undefined): Record<string, string> | null {
  const path = safeNextPath(next, "");
  return path && path !== "/" ? { next: path } : null;
}

export async function sendVerificationEmail(
  user: { id: string; email: string; name: string },
  next?: string,
): Promise<void> {
  await invalidateUserTokens(user.id, "email_verification");
  const token = await issueUserToken(user.id, "email_verification", verificationPayload(next));
  await queueEmail({
    to: user.email,
    template: "verify_email",
    userId: user.id,
    data: { name: user.name, url: appLink(`/verify-email?token=${encodeURIComponent(token)}`) },
  });
}

async function startSession(user: typeof users.$inferSelect, meta: RequestMeta): Promise<AuthResult> {
  const knownDevice = await hasSessionForDevice(user.id, meta.deviceId);
  const { token, session } = await createSession({
    userId: user.id,
    deviceId: meta.deviceId,
    userAgent: meta.userAgent,
    ipAddress: meta.ip,
  });
  const loginAt = now();
  await db.update(users).set({ lastLoginAt: loginAt }).where(eq(users.id, user.id));
  if (!knownDevice) {
    const [previous] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(sessions)
      .where(eq(sessions.userId, user.id));
    if ((previous?.count ?? 0) > 1) {
      const loginTime = new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        dateStyle: "long",
        timeStyle: "short",
      }).format(loginAt);
      await queueEmail({
        to: user.email,
        template: "new_device_login",
        userId: user.id,
        data: {
          user_agent: meta.userAgent?.slice(0, 120) ?? "tidak diketahui",
          ip: meta.ip,
          time: loginTime,
          url: appLink("/account/security"),
        },
      });
      await runEffects([
        securityNoticeEffect(
          user.id,
          "Login dari perangkat baru",
          `Ada login baru pada ${loginTime}. Jika bukan kamu, keluarkan sesi itu dan ganti password.`,
        ),
      ]);
    }
  }
  return {
    user: toSessionUser({ ...user, lastLoginAt: loginAt }),
    sessionToken: token,
    sessionId: session.id,
  };
}

export async function register(
  input: {
    email: string;
    password: string;
    name: string;
    accept_terms: boolean;
    age_confirmed: boolean;
    turnstile_token?: string | undefined;
    next?: string | undefined;
  },
  meta: RequestMeta,
): Promise<AuthResult> {
  enforceRateLimit("register", meta.ip, 5, HOUR);
  await assertTurnstile(input.turnstile_token, { ip: meta.ip, action: "register" });
  if (!input.accept_terms || !input.age_confirmed) {
    throw new AppError("CONSENT_REQUIRED", 422, {
      details: [
        ...(input.accept_terms
          ? []
          : [{ field: "accept_terms", message: "Setujui S&K dan Kebijakan Privasi." }]),
        ...(input.age_confirmed
          ? []
          : [{ field: "age_confirmed", message: "Kamu harus berusia 17 tahun ke atas." }]),
      ],
    });
  }
  const email = emailSchema.parse(input.email);
  assertPasswordAllowed(input.password, { email });
  if (await findUserByEmail(email)) throw conflict("EMAIL_ALREADY_REGISTERED");

  const passwordHash = await hashPassword(input.password);
  const documents = await getActiveConsentDocuments();
  const created = await db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({ email, passwordHash, name: input.name.trim(), ageConfirmedAt: now() })
      .onConflictDoNothing()
      .returning();
    if (!user) throw conflict("EMAIL_ALREADY_REGISTERED");
    await recordConsents(
      user.id,
      documents.map((document) => document.id),
      meta.ip,
      tx,
    );
    return user;
  });
  await sendVerificationEmail(created, input.next);
  logger.security("register", { user_id: created.id });
  return startSession(created, meta);
}

export async function verifyEmail(token: string): Promise<{ next: string | null }> {
  const row = await consumeUserToken("email_verification", token);
  await db
    .update(users)
    .set({ emailVerifiedAt: now(), updatedAt: now() })
    .where(and(eq(users.id, row.userId), isNull(users.emailVerifiedAt)));
  return { next: safeNextPath(row.payload?.next, "") || null };
}

export async function resendVerification(user: SessionUser, ip: string, next?: string): Promise<void> {
  if (user.emailVerifiedAt) throw conflict("EMAIL_ALREADY_VERIFIED");
  enforceRateLimit("resend-verification:email", user.email, 3, HOUR);
  enforceRateLimit("resend-verification:ip", ip, 10, HOUR);
  await sendVerificationEmail(user, next);
}

export async function login(
  input: { email: string; password: string; turnstile_token?: string | undefined },
  meta: RequestMeta,
): Promise<AuthResult> {
  const email = input.email.trim().toLowerCase();
  enforceRateLimit("login", `${meta.ip}:${email}`, getEnv().LOGIN_RATE_LIMIT_MAX, 15 * 60_000);
  const lockRemaining = loginLockRemainingMs(email, meta.ip);
  if (lockRemaining > 0) {
    logger.security("login_locked", { ip: meta.ip });
    throw tooManyRequests(lockRemaining / 1000, "LOGIN_TEMPORARILY_LOCKED");
  }
  if (loginRequiresCaptcha(email, meta.ip)) {
    await assertTurnstile(input.turnstile_token, { ip: meta.ip, action: "login" });
  }
  const user = await findUserByEmail(email);
  if (!user?.passwordHash || user.status === "deleted") {
    await burnPasswordVerification(input.password);
    recordLoginFailure(email, meta.ip);
    logger.security("login_failed", { ip: meta.ip, reason: "unknown_account" });
    throw new AppError("INVALID_CREDENTIALS", 401);
  }
  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    recordLoginFailure(email, meta.ip);
    logger.security("login_failed", { ip: meta.ip, user_id: user.id, reason: "bad_password" });
    throw new AppError("INVALID_CREDENTIALS", 401);
  }
  if (user.status === "suspended") {
    logger.security("login_suspended", { user_id: user.id });
    throw new AppError("ACCOUNT_SUSPENDED", 403);
  }
  recordLoginSuccess(email);
  logger.security("login_success", { user_id: user.id, ip: meta.ip });
  return startSession(user, meta);
}

export async function forgotPassword(
  input: { email: string; turnstile_token?: string | undefined },
  meta: RequestMeta,
): Promise<void> {
  await assertTurnstile(input.turnstile_token, { ip: meta.ip, action: "forgot_password" });
  const email = input.email.trim().toLowerCase();
  const allowedByIp = (() => {
    try {
      enforceRateLimit("forgot-password:ip", meta.ip, 10, HOUR);
      enforceRateLimit("forgot-password:email", email, 3, HOUR);
      return true;
    } catch {
      return false;
    }
  })();
  if (!allowedByIp) return;
  const user = await findUserByEmail(email);
  if (user?.status !== "active") return;
  await invalidateUserTokens(user.id, "password_reset");
  const token = await issueUserToken(user.id, "password_reset");
  await queueEmail({
    to: user.email,
    template: "password_reset",
    userId: user.id,
    data: { url: appLink(`/reset-password?token=${encodeURIComponent(token)}`) },
  });
}

export async function resetPassword(input: { token: string; password: string }): Promise<void> {
  const row = await consumeUserToken("password_reset", input.token);
  const [user] = await db.select().from(users).where(eq(users.id, row.userId)).limit(1);
  if (!user || user.status === "deleted") throw new AppError("TOKEN_INVALID", 400);
  assertPasswordAllowed(input.password, { email: user.email, username: user.username });
  const passwordHash = await hashPassword(input.password);
  await db.transaction(async (tx) => {
    await tx.update(users).set({ passwordHash, updatedAt: now() }).where(eq(users.id, user.id));
    await revokeAllSessions(user.id, {}, tx);
  });
  await queueEmail({ to: user.email, template: "password_changed", userId: user.id, data: {} });
  await runEffects([
    securityNoticeEffect(
      user.id,
      "Password direset",
      "Password akun kamu direset lewat email. Semua sesi lama sudah dikeluarkan.",
    ),
  ]);
  logger.security("password_reset", { user_id: user.id });
}

export type GoogleProfile = { sub: string; email: string; emailVerified: boolean; name: string };

export async function loginWithGoogle(
  profile: GoogleProfile,
  meta: RequestMeta,
): Promise<AuthResult & { created: boolean }> {
  const [linked] = await db
    .select({ user: users })
    .from(oauthAccounts)
    .innerJoin(users, eq(users.id, oauthAccounts.userId))
    .where(and(eq(oauthAccounts.provider, "google"), eq(oauthAccounts.providerUserId, profile.sub)))
    .limit(1);
  if (linked) {
    if (linked.user.status === "suspended") throw new AppError("ACCOUNT_SUSPENDED", 403);
    if (linked.user.status === "deleted") throw new AppError("OAUTH_FAILED", 403);
    logger.security("login_success", { user_id: linked.user.id, method: "google" });
    return { ...(await startSession(linked.user, meta)), created: false };
  }
  if (!profile.emailVerified) throw new AppError("OAUTH_EMAIL_NOT_VERIFIED", 403);
  const email = profile.email.toLowerCase();
  const existing = await findUserByEmail(email);
  if (existing) {
    if (existing.status === "suspended") throw new AppError("ACCOUNT_SUSPENDED", 403);
    if (existing.status === "deleted") throw new AppError("OAUTH_FAILED", 403);
    await db.transaction(async (tx) => {
      await tx
        .insert(oauthAccounts)
        .values({ userId: existing.id, provider: "google", providerUserId: profile.sub, email });
      if (!existing.emailVerifiedAt) {
        await tx
          .update(users)
          .set({ emailVerifiedAt: now(), updatedAt: now() })
          .where(eq(users.id, existing.id));
      }
    });
    await queueEmail({ to: existing.email, template: "google_linked", userId: existing.id, data: {} });
    await runEffects([
      securityNoticeEffect(
        existing.id,
        "Akun Google terhubung",
        "Akun Google sekarang bisa dipakai untuk login ke akun kamu. Jika bukan kamu, segera ganti password.",
      ),
    ]);
    logger.security("google_linked", { user_id: existing.id });
    const refreshed = { ...existing, emailVerifiedAt: existing.emailVerifiedAt ?? now() };
    return { ...(await startSession(refreshed, meta)), created: false };
  }
  const created = await db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({
        email,
        name: profile.name.slice(0, 120) || email.split("@")[0] || "Pengguna",
        emailVerifiedAt: now(),
      })
      .returning();
    if (!user) throw new AppError("OAUTH_FAILED", 500);
    await tx
      .insert(oauthAccounts)
      .values({ userId: user.id, provider: "google", providerUserId: profile.sub, email });
    return user;
  });
  logger.security("register", { user_id: created.id, method: "google" });
  return { ...(await startSession(created, meta)), created: true };
}
