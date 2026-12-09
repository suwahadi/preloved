import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { type DbExecutor, db } from "../../db/client";
import { sessions, users } from "../../db/schema";
import { now } from "../../lib/time/clock";

export type UserRow = typeof users.$inferSelect;

export async function findUserById(userId: string, executor: DbExecutor = db): Promise<UserRow | null> {
  const [row] = await executor.select().from(users).where(eq(users.id, userId)).limit(1);
  return row ?? null;
}

export async function findUserIdByEmail(email: string, executor: DbExecutor = db): Promise<string | null> {
  const [row] = await executor
    .select({ id: users.id })
    .from(users)
    .where(sql`lower(${users.email}) = ${email.toLowerCase()}`)
    .limit(1);
  return row?.id ?? null;
}

export async function updateUser(
  userId: string,
  values: Partial<typeof users.$inferInsert>,
  executor: DbExecutor = db,
): Promise<UserRow> {
  const [row] = await executor
    .update(users)
    .set({ ...values, updatedAt: now() })
    .where(eq(users.id, userId))
    .returning();
  if (!row) throw new Error("User not found for update");
  return row;
}

export async function listActiveSessions(userId: string, executor: DbExecutor = db) {
  return executor
    .select()
    .from(sessions)
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt), gt(sessions.expiresAt, now())))
    .orderBy(desc(sessions.lastSeenAt))
    .limit(100);
}

export async function revokeUserSession(
  userId: string,
  sessionId: string,
  executor: DbExecutor = db,
): Promise<boolean> {
  const rows = await executor
    .update(sessions)
    .set({ revokedAt: now() })
    .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId), isNull(sessions.revokedAt)))
    .returning({ id: sessions.id });
  return rows.length > 0;
}
