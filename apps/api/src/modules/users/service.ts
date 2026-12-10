import type { z } from "@hono/zod-openapi";
import { toWibIso, VACATION_MAX_DAYS } from "@preloved/shared";
import { db } from "../../db/client";
import { isUniqueViolation } from "../../db/errors";
import { mediaObjects } from "../../db/schema";
import { appLink } from "../../lib/app-url";
import { runEffects, securityNoticeEffect } from "../../lib/effects";
import { queueEmail } from "../../lib/email/service";
import { AppError, conflict, fieldError, notFound } from "../../lib/errors";
import { logger } from "../../lib/logger";
import { avatarKeyPrefix } from "../../lib/media/urls";
import { enforceRateLimit, HOUR } from "../../lib/rate-limit";
import { now } from "../../lib/time/clock";
import type { SessionUser } from "../../types";
import { assertPasswordAllowed, hashPassword, verifyPassword } from "../auth/password-policy";
import type { RequestMeta } from "../auth/service";
import { createSession, revokeAllSessions, toSessionUser } from "../auth/session-store";
import { consumeUserToken, invalidateUserTokens, issueUserToken } from "../auth/tokens";
import { pendingConsentDocuments, recordConsents } from "../legal/service";
import {
  deleteMediaAfterCommit,
  enforceUploadRate,
  markMediaForDeletion,
  storeImage,
  withStoredMedia,
} from "../media/service";
import { toMeUser } from "./presenter";
import {
  findUserById,
  findUserIdByEmail,
  listActiveSessions,
  revokeUserSession,
  type UserRow,
  updateUser,
} from "./repository";
import type { ProfileSchema, SessionItemSchema } from "./schemas";

type Profile = z.infer<typeof ProfileSchema>;
type SessionItem = z.infer<typeof SessionItemSchema>;

export function toProfile(row: UserRow): Profile {
  return {
    ...toMeUser(toSessionUser(row)),
    bio: row.bio,
    notification_preferences: { email_offers: row.emailOffersEnabled, email_chat: row.emailChatEnabled },
  };
}

async function loadUserOrThrow(userId: string): Promise<UserRow> {
  const row = await findUserById(userId);
  if (!row || row.status === "deleted") throw notFound();
  return row;
}

export async function getProfile(userId: string): Promise<Profile> {
  return toProfile(await loadUserOrThrow(userId));
}

export async function updateProfile(
  userId: string,
  patch: {
    name?: string | undefined;
    username?: string | null | undefined;
    phone?: string | null | undefined;
    bio?: string | null | undefined;
  },
): Promise<Profile> {
  const values: Partial<UserRow> = {};
  if (patch.name !== undefined) values.name = patch.name;
  if (patch.username !== undefined) values.username = patch.username;
  if (patch.phone !== undefined) values.phone = patch.phone;
  if (patch.bio !== undefined) values.bio = patch.bio && patch.bio.length > 0 ? patch.bio : null;
  if (Object.keys(values).length === 0) return getProfile(userId);
  try {
    return toProfile(await updateUser(userId, values));
  } catch (error) {
    if (isUniqueViolation(error, "users_username_unique")) throw conflict("USERNAME_TAKEN");
    throw error;
  }
}

async function assertCurrentPassword(
  user: UserRow,
  password: string | undefined,
  field: string,
): Promise<void> {
  if (!user.passwordHash) return;
  if (!password || !(await verifyPassword(password, user.passwordHash))) {
    throw new AppError("PASSWORD_INCORRECT", 422, { details: [{ field, message: "Password salah." }] });
  }
}

export async function changePassword(
  userId: string,
  meta: RequestMeta,
  input: { current_password?: string | undefined; new_password: string },
): Promise<{ sessionToken: string }> {
  enforceRateLimit("change-password", userId, 10, HOUR);
  const user = await loadUserOrThrow(userId);
  await assertCurrentPassword(user, input.current_password, "current_password");
  assertPasswordAllowed(input.new_password, { email: user.email, username: user.username }, "new_password");
  const passwordHash = await hashPassword(input.new_password);
  const { token } = await db.transaction(async (tx) => {
    await updateUser(user.id, { passwordHash }, tx);
    await revokeAllSessions(user.id, {}, tx);
    await invalidateUserTokens(user.id, "password_reset", tx);
    return createSession(
      { userId: user.id, deviceId: meta.deviceId, userAgent: meta.userAgent, ipAddress: meta.ip },
      tx,
    );
  });
  await queueEmail({ to: user.email, template: "password_changed", userId: user.id, data: {} });
  await runEffects([
    securityNoticeEffect(
      user.id,
      "Password diganti",
      "Password akun kamu baru saja diganti. Jika bukan kamu, segera reset password.",
    ),
  ]);
  logger.security("password_changed", { user_id: user.id });
  return { sessionToken: token };
}

export async function requestEmailChange(
  userId: string,
  input: { new_email: string; password?: string | undefined },
): Promise<void> {
  enforceRateLimit("email-change", userId, 5, HOUR);
  const user = await loadUserOrThrow(userId);
  await assertCurrentPassword(user, input.password, "password");
  if (input.new_email === user.email.toLowerCase()) {
    throw fieldError("new_email", "Email baru sama dengan email sekarang.");
  }
  if (await findUserIdByEmail(input.new_email)) throw conflict("EMAIL_ALREADY_REGISTERED");
  await invalidateUserTokens(user.id, "email_change_confirm");
  const token = await issueUserToken(user.id, "email_change_confirm", { new_email: input.new_email });
  await queueEmail({
    to: input.new_email,
    template: "email_change_new",
    userId: user.id,
    data: { url: appLink(`/email-change/confirm?token=${encodeURIComponent(token)}`) },
  });
  logger.security("email_change_requested", { user_id: user.id });
}

export async function confirmEmailChange(token: string): Promise<void> {
  const result = await db
    .transaction(async (tx) => {
      const row = await consumeUserToken("email_change_confirm", token, tx);
      const newEmail = row.payload?.new_email;
      const user = await findUserById(row.userId, tx);
      if (!newEmail || !user || user.status === "deleted") throw new AppError("TOKEN_INVALID", 400);
      const taken = await findUserIdByEmail(newEmail, tx);
      if (taken && taken !== user.id) throw conflict("EMAIL_ALREADY_REGISTERED");
      await updateUser(user.id, { email: newEmail, emailVerifiedAt: now() }, tx);
      await invalidateUserTokens(user.id, "email_change_cancel", tx);
      const cancelToken = await issueUserToken(
        user.id,
        "email_change_cancel",
        { old_email: user.email, new_email: newEmail },
        tx,
      );
      return { user, newEmail, cancelToken };
    })
    .catch((error: unknown) => {
      if (isUniqueViolation(error, "users_email_lower_unique")) throw conflict("EMAIL_ALREADY_REGISTERED");
      throw error;
    });
  await queueEmail({
    to: result.user.email,
    template: "email_change_old",
    userId: result.user.id,
    data: {
      new_email: result.newEmail,
      url: appLink(`/email-change/cancel?token=${encodeURIComponent(result.cancelToken)}`),
    },
  });
  await runEffects([
    securityNoticeEffect(
      result.user.id,
      "Email akun diganti",
      `Email akun kamu sekarang ${result.newEmail}. Jika bukan kamu, batalkan lewat email di alamat lama.`,
    ),
  ]);
  logger.security("email_changed", { user_id: result.user.id });
}

export async function cancelEmailChange(token: string): Promise<void> {
  const result = await db
    .transaction(async (tx) => {
      const row = await consumeUserToken("email_change_cancel", token, tx);
      const oldEmail = row.payload?.old_email;
      const user = await findUserById(row.userId, tx);
      if (!oldEmail || !user || user.status === "deleted") throw new AppError("TOKEN_INVALID", 400);
      const taken = await findUserIdByEmail(oldEmail, tx);
      if (taken && taken !== user.id) throw conflict("EMAIL_ALREADY_REGISTERED");
      await updateUser(user.id, { email: oldEmail, emailVerifiedAt: user.emailVerifiedAt ?? now() }, tx);
      await invalidateUserTokens(user.id, "email_change_confirm", tx);
      await revokeAllSessions(user.id, {}, tx);
      return { userId: user.id, oldEmail };
    })
    .catch((error: unknown) => {
      if (isUniqueViolation(error, "users_email_lower_unique")) throw conflict("EMAIL_ALREADY_REGISTERED");
      throw error;
    });
  await queueEmail({
    to: result.oldEmail,
    template: "email_change_cancelled",
    userId: result.userId,
    data: {},
  });
  await runEffects([
    securityNoticeEffect(
      result.userId,
      "Perubahan email dibatalkan",
      `Email akun kembali ke ${result.oldEmail}. Semua sesi sudah dikeluarkan. Ganti password jika perlu.`,
    ),
  ]);
  logger.security("email_change_cancelled", { user_id: result.userId });
}

export async function listSessions(userId: string, currentSessionId: string): Promise<SessionItem[]> {
  const rows = await listActiveSessions(userId);
  return rows.map((row) => ({
    id: row.id,
    user_agent: row.userAgent,
    ip_address: row.ipAddress,
    current: row.id === currentSessionId,
    last_seen_at: toWibIso(row.lastSeenAt),
    created_at: toWibIso(row.createdAt),
  }));
}

export async function revokeSessionById(
  userId: string,
  currentSessionId: string,
  sessionId: string,
): Promise<void> {
  if (sessionId === currentSessionId) {
    throw fieldError("id", "Gunakan tombol keluar untuk mengakhiri sesi ini.");
  }
  const revoked = await revokeUserSession(userId, sessionId);
  if (!revoked) throw notFound("Sesi tidak ditemukan.");
  logger.security("session_revoked", { user_id: userId });
}

export async function revokeOtherSessions(userId: string, currentSessionId: string): Promise<number> {
  const count = await revokeAllSessions(userId, { exceptSessionId: currentSessionId });
  logger.security("sessions_revoked", { user_id: userId, count });
  return count;
}

export async function updateNotificationPreferences(
  userId: string,
  input: { email_offers?: boolean | undefined; email_chat?: boolean | undefined },
): Promise<Profile> {
  const values: Partial<UserRow> = {};
  if (input.email_offers !== undefined) values.emailOffersEnabled = input.email_offers;
  if (input.email_chat !== undefined) values.emailChatEnabled = input.email_chat;
  if (Object.keys(values).length === 0) return getProfile(userId);
  return toProfile(await updateUser(userId, values));
}

export async function acceptConsents(
  user: SessionUser,
  input: { accept_terms: true; age_confirmed?: boolean | undefined },
  ipAddress: string,
): Promise<SessionUser> {
  if (!user.ageConfirmedAt && input.age_confirmed !== true) {
    throw new AppError("CONSENT_REQUIRED", 422, {
      details: [{ field: "age_confirmed", message: "Kamu harus berusia 17 tahun ke atas." }],
    });
  }
  const updated = await db.transaction(async (tx) => {
    const pending = await pendingConsentDocuments(user.id, tx);
    await recordConsents(
      user.id,
      pending.map((document) => document.id),
      ipAddress,
      tx,
    );
    if (user.ageConfirmedAt) return null;
    return updateUser(user.id, { ageConfirmedAt: now() }, tx);
  });
  return updated ? toSessionUser(updated) : user;
}

export async function setAvatar(userId: string, bytes: Uint8Array): Promise<Profile> {
  enforceUploadRate(userId);
  const media = await storeImage({
    bytes,
    bucket: "public",
    purpose: "avatar",
    uploadedBy: userId,
    keyPrefix: (mediaId) => avatarKeyPrefix(userId, mediaId),
  });
  const { row, previous } = await withStoredMedia(media, () =>
    db.transaction(async (tx) => {
      const current = await findUserById(userId, tx);
      if (!current) throw notFound();
      await tx.insert(mediaObjects).values(media);
      const updated = await updateUser(userId, { avatarMediaId: media.id }, tx);
      const previousId = current.avatarMediaId;
      if (previousId) await markMediaForDeletion(tx, [previousId]);
      return { row: updated, previous: previousId };
    }),
  );
  if (previous) await deleteMediaAfterCommit([previous]);
  return toProfile(row);
}

export async function removeAvatar(userId: string): Promise<Profile> {
  const { row, previous } = await db.transaction(async (tx) => {
    const current = await findUserById(userId, tx);
    if (!current) throw notFound();
    const updated = await updateUser(userId, { avatarMediaId: null }, tx);
    if (current.avatarMediaId) await markMediaForDeletion(tx, [current.avatarMediaId]);
    return { row: updated, previous: current.avatarMediaId };
  });
  if (previous) await deleteMediaAfterCommit([previous]);
  return toProfile(row);
}

const DAY_MS = 24 * HOUR;

export async function setVacation(
  userId: string,
  input: { starts_at: Date; ends_at: Date } | null,
): Promise<Profile> {
  if (!input) {
    return toProfile(await updateUser(userId, { vacationStartsAt: null, vacationEndsAt: null }));
  }
  const current = now();
  if (input.ends_at.getTime() <= input.starts_at.getTime()) {
    throw fieldError("ends_at", "Tanggal selesai harus setelah tanggal mulai.");
  }
  if (input.ends_at.getTime() <= current.getTime()) {
    throw fieldError("ends_at", "Tanggal selesai harus di masa depan.");
  }
  if (input.ends_at.getTime() - input.starts_at.getTime() > VACATION_MAX_DAYS * DAY_MS) {
    throw fieldError("ends_at", `Mode libur maksimal ${VACATION_MAX_DAYS} hari.`);
  }
  return toProfile(
    await updateUser(userId, { vacationStartsAt: input.starts_at, vacationEndsAt: input.ends_at }),
  );
}
