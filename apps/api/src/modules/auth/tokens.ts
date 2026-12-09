import type { UserTokenType } from "@preloved/shared";
import { and, eq, gt, isNull } from "drizzle-orm";
import { type DbExecutor, db } from "../../db/client";
import { userTokens } from "../../db/schema";
import { randomToken, sha256Hex } from "../../lib/crypto";
import { AppError } from "../../lib/errors";
import { now } from "../../lib/time/clock";

export const TOKEN_TTL_MS: Record<UserTokenType, number> = {
  email_verification: 24 * 60 * 60_000,
  password_reset: 60 * 60_000,
  email_change_confirm: 24 * 60 * 60_000,
  email_change_cancel: 48 * 60 * 60_000,
};

export async function issueUserToken(
  userId: string,
  type: UserTokenType,
  payload: Record<string, string> | null = null,
  executor: DbExecutor = db,
): Promise<string> {
  const token = randomToken(32);
  await executor.insert(userTokens).values({
    userId,
    type,
    tokenHash: sha256Hex(token),
    payload,
    expiresAt: new Date(now().getTime() + TOKEN_TTL_MS[type]),
  });
  return token;
}

export async function consumeUserToken(type: UserTokenType, token: string, executor: DbExecutor = db) {
  const [row] = await executor
    .update(userTokens)
    .set({ usedAt: now() })
    .where(
      and(
        eq(userTokens.tokenHash, sha256Hex(token)),
        eq(userTokens.type, type),
        isNull(userTokens.usedAt),
        gt(userTokens.expiresAt, now()),
      ),
    )
    .returning();
  if (!row) throw new AppError("TOKEN_INVALID", 400);
  return row;
}

export async function invalidateUserTokens(
  userId: string,
  type: UserTokenType,
  executor: DbExecutor = db,
): Promise<void> {
  await executor
    .update(userTokens)
    .set({ usedAt: now() })
    .where(and(eq(userTokens.userId, userId), eq(userTokens.type, type), isNull(userTokens.usedAt)));
}
