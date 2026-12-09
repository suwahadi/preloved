import { and, eq } from "drizzle-orm";
import type { Transaction } from "../db/client";
import { idempotencyKeys } from "../db/schema";
import { sha256Hex } from "./crypto";
import { conflict } from "./errors";
import { now } from "./time/clock";

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60_000;

export type IdempotencyRequest = { userId: string; scope: string; key: string; request: unknown };

export type IdempotentResult<T> = { replayed: boolean; value: T };

export function requestHash(request: unknown): string {
  return sha256Hex(JSON.stringify(request));
}

export async function idempotent<T>(
  tx: Transaction,
  input: IdempotencyRequest,
  run: () => Promise<T>,
): Promise<IdempotentResult<T>> {
  const hash = requestHash(input.request);
  const at = now();
  const [claimed] = await tx
    .insert(idempotencyKeys)
    .values({
      userId: input.userId,
      scope: input.scope,
      key: input.key,
      requestHash: hash,
      createdAt: at,
      expiresAt: new Date(at.getTime() + IDEMPOTENCY_TTL_MS),
    })
    .onConflictDoNothing()
    .returning({ id: idempotencyKeys.id });
  if (!claimed) {
    const [existing] = await tx
      .select()
      .from(idempotencyKeys)
      .where(
        and(
          eq(idempotencyKeys.userId, input.userId),
          eq(idempotencyKeys.scope, input.scope),
          eq(idempotencyKeys.key, input.key),
        ),
      )
      .limit(1);
    if (!existing || existing.requestHash !== hash || existing.responseBody === null) {
      throw conflict("IDEMPOTENCY_CONFLICT");
    }
    return { replayed: true, value: existing.responseBody as T };
  }
  const value = await run();
  await tx
    .update(idempotencyKeys)
    .set({ responseStatus: 200, responseBody: value as unknown })
    .where(eq(idempotencyKeys.id, claimed.id));
  return { replayed: false, value };
}
