import { z } from "@hono/zod-openapi";
import { toWibIso } from "@preloved/shared";
import { and, eq, sql } from "drizzle-orm";
import { db } from "../../db/client";
import { userAddresses } from "../../db/schema";
import { avatarUrl } from "../../lib/media/urls";
import { now } from "../../lib/time/clock";
import type { SessionUser } from "../../types";
import { pendingConsentDocuments } from "../legal/service";

export const MeUserSchema = z
  .object({
    id: z.uuid(),
    email: z.string(),
    name: z.string(),
    username: z.string().nullable(),
    phone: z.string().nullable(),
    role: z.enum(["user", "admin"]),
    avatar_url: z.string().nullable(),
    email_verified: z.boolean(),
    has_password: z.boolean(),
    on_vacation: z.boolean(),
    vacation_starts_at: z.string().nullable(),
    vacation_ends_at: z.string().nullable(),
    created_at: z.string(),
  })
  .openapi("MeUser");

export const MeFlagsSchema = z
  .object({
    email_verified: z.boolean(),
    seller_ready: z.boolean(),
    consent_pending: z.boolean(),
    age_confirmation_pending: z.boolean(),
    pending_documents: z.array(z.object({ type: z.string(), version: z.number().int() })),
  })
  .openapi("MeFlags");

export const MeSchema = z.object({ user: MeUserSchema, flags: MeFlagsSchema }).openapi("Me");

export function isOnVacation(
  user: { vacationStartsAt: Date | null; vacationEndsAt: Date | null },
  at: Date = now(),
): boolean {
  if (!user.vacationStartsAt || !user.vacationEndsAt) return false;
  return user.vacationStartsAt.getTime() <= at.getTime() && at.getTime() < user.vacationEndsAt.getTime();
}

export async function hasDefaultOriginAddress(userId: string): Promise<boolean> {
  const [row] = await db
    .select({ one: sql<number>`1` })
    .from(userAddresses)
    .where(and(eq(userAddresses.userId, userId), eq(userAddresses.isDefaultOrigin, true)))
    .limit(1);
  return Boolean(row);
}

export function toMeUser(user: SessionUser): z.infer<typeof MeUserSchema> {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    username: user.username,
    phone: user.phone,
    role: user.role,
    avatar_url: avatarUrl(user.id, user.avatarMediaId),
    email_verified: Boolean(user.emailVerifiedAt),
    has_password: Boolean(user.passwordHash),
    on_vacation: isOnVacation(user),
    vacation_starts_at: user.vacationStartsAt ? toWibIso(user.vacationStartsAt) : null,
    vacation_ends_at: user.vacationEndsAt ? toWibIso(user.vacationEndsAt) : null,
    created_at: toWibIso(user.createdAt),
  };
}

export async function buildMe(user: SessionUser): Promise<z.infer<typeof MeSchema>> {
  const [pending, hasOrigin] = await Promise.all([
    pendingConsentDocuments(user.id),
    hasDefaultOriginAddress(user.id),
  ]);
  return {
    user: toMeUser(user),
    flags: {
      email_verified: Boolean(user.emailVerifiedAt),
      seller_ready: Boolean(user.username && user.phone && hasOrigin),
      consent_pending: pending.length > 0 || !user.ageConfirmedAt,
      age_confirmation_pending: !user.ageConfirmedAt,
      pending_documents: pending.map((document) => ({ type: document.type, version: document.version })),
    },
  };
}
