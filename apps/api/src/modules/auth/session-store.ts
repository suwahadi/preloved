import { and, eq, gt, isNull, ne, sql } from "drizzle-orm";
import { getEnv } from "../../config/env";
import { type DbExecutor, db } from "../../db/client";
import { sessions, users } from "../../db/schema";
import { randomToken, sha256Hex } from "../../lib/crypto";
import { now } from "../../lib/time/clock";
import type { CurrentSession, SessionUser } from "../../types";

const LAST_SEEN_INTERVAL_MS = 5 * 60_000;

export function sessionTtlMs(): number {
  return getEnv().SESSION_TTL_DAYS * 24 * 60 * 60_000;
}

export async function createSession(
  input: { userId: string; deviceId: string; userAgent: string | undefined; ipAddress: string },
  executor: DbExecutor = db,
): Promise<{ token: string; session: CurrentSession }> {
  const token = randomToken(32);
  const current = now();
  const expiresAt = new Date(current.getTime() + sessionTtlMs());
  const [row] = await executor
    .insert(sessions)
    .values({
      userId: input.userId,
      tokenHash: sha256Hex(token),
      deviceId: input.deviceId,
      userAgent: input.userAgent?.slice(0, 500) ?? null,
      ipAddress: input.ipAddress,
      expiresAt,
      lastSeenAt: current,
      createdAt: current,
    })
    .returning();
  if (!row) throw new Error("Failed to create session");
  return {
    token,
    session: {
      id: row.id,
      userId: row.userId,
      deviceId: row.deviceId,
      expiresAt: row.expiresAt,
      lastSeenAt: row.lastSeenAt,
    },
  };
}

export type ValidatedSession = { session: CurrentSession; user: SessionUser; renewed: boolean };

export async function validateSessionToken(token: string): Promise<ValidatedSession | null> {
  const current = now();
  const [row] = await db
    .select({ session: sessions, user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(
      and(
        eq(sessions.tokenHash, sha256Hex(token)),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, current),
      ),
    )
    .limit(1);
  if (row?.user.status !== "active") return null;

  const ttl = sessionTtlMs();
  let expiresAt = row.session.expiresAt;
  let lastSeenAt = row.session.lastSeenAt;
  let renewed = false;
  const updates: Partial<typeof sessions.$inferInsert> = {};
  if (expiresAt.getTime() - current.getTime() < ttl / 2) {
    expiresAt = new Date(current.getTime() + ttl);
    updates.expiresAt = expiresAt;
    renewed = true;
  }
  if (current.getTime() - lastSeenAt.getTime() > LAST_SEEN_INTERVAL_MS) {
    lastSeenAt = current;
    updates.lastSeenAt = current;
  }
  if (Object.keys(updates).length > 0) {
    await db.update(sessions).set(updates).where(eq(sessions.id, row.session.id));
  }

  return {
    renewed,
    session: {
      id: row.session.id,
      userId: row.session.userId,
      deviceId: row.session.deviceId,
      expiresAt,
      lastSeenAt,
    },
    user: toSessionUser(row.user),
  };
}

export function toSessionUser(row: typeof users.$inferSelect): SessionUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    username: row.username,
    phone: row.phone,
    role: row.role,
    status: row.status,
    emailVerifiedAt: row.emailVerifiedAt,
    passwordHash: row.passwordHash,
    avatarMediaId: row.avatarMediaId,
    vacationStartsAt: row.vacationStartsAt,
    vacationEndsAt: row.vacationEndsAt,
    ageConfirmedAt: row.ageConfirmedAt,
    createdAt: row.createdAt,
  };
}

export async function revokeSession(sessionId: string, executor: DbExecutor = db): Promise<void> {
  await executor
    .update(sessions)
    .set({ revokedAt: now() })
    .where(and(eq(sessions.id, sessionId), isNull(sessions.revokedAt)));
}

export async function revokeAllSessions(
  userId: string,
  options: { exceptSessionId?: string } = {},
  executor: DbExecutor = db,
): Promise<number> {
  const conditions = [eq(sessions.userId, userId), isNull(sessions.revokedAt)];
  if (options.exceptSessionId) conditions.push(ne(sessions.id, options.exceptSessionId));
  const rows = await executor
    .update(sessions)
    .set({ revokedAt: now() })
    .where(and(...conditions))
    .returning({ id: sessions.id });
  return rows.length;
}

export async function hasSessionForDevice(userId: string, deviceId: string): Promise<boolean> {
  const [row] = await db
    .select({ exists: sql<number>`1` })
    .from(sessions)
    .where(and(eq(sessions.userId, userId), eq(sessions.deviceId, deviceId)))
    .limit(1);
  return Boolean(row);
}
