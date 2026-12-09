import type { LedgerEntryType, LedgerReferenceType, WalletBucket } from "@preloved/shared";
import { asc, eq, inArray } from "drizzle-orm";
import type { Transaction } from "../../db/client";
import { walletLedgerEntries, wallets } from "../../db/schema";
import { AppError } from "../../lib/errors";
import { now } from "../../lib/time/clock";

export type LedgerEntryInput = {
  userId: string;
  bucket: WalletBucket;
  direction: "credit" | "debit";
  amount: number;
  entryType: LedgerEntryType;
  referenceType: LedgerReferenceType;
  referenceId: string;
  description: string;
  createdBy?: string | null;
};

type Balances = Record<WalletBucket, number>;

export function ledgerIdempotencyKey(entry: LedgerEntryInput): string {
  return [
    entry.entryType,
    entry.referenceType,
    entry.referenceId,
    entry.userId,
    entry.bucket,
    entry.direction,
  ].join(":");
}

export function applyEntry(balances: Balances, entry: LedgerEntryInput): Balances {
  const delta = entry.direction === "credit" ? entry.amount : -entry.amount;
  return { ...balances, [entry.bucket]: balances[entry.bucket] + delta };
}

export async function postLedgerEntries(
  tx: Transaction,
  entries: LedgerEntryInput[],
  options: { at?: Date } = {},
): Promise<number> {
  const effective = entries.filter((entry) => entry.amount > 0);
  for (const entry of effective) {
    if (!Number.isSafeInteger(entry.amount)) throw new Error("ledger amount must be a safe integer");
  }
  if (effective.length === 0) return 0;
  const keys = effective.map(ledgerIdempotencyKey);
  if (new Set(keys).size !== keys.length) throw new Error("duplicate ledger keys in one posting");
  const existing = await tx
    .select({ key: walletLedgerEntries.idempotencyKey })
    .from(walletLedgerEntries)
    .where(inArray(walletLedgerEntries.idempotencyKey, keys));
  const seen = new Set(existing.map((row) => row.key));
  const pending = effective.filter((entry) => !seen.has(ledgerIdempotencyKey(entry)));
  if (pending.length === 0) return 0;

  const userIds = [...new Set(pending.map((entry) => entry.userId))].sort();
  await tx
    .insert(wallets)
    .values(userIds.map((userId) => ({ userId })))
    .onConflictDoNothing();
  const locked = await tx
    .select()
    .from(wallets)
    .where(inArray(wallets.userId, userIds))
    .orderBy(asc(wallets.userId))
    .for("update");
  const balances = new Map<string, Balances>(
    locked.map((row) => [
      row.userId,
      { pending: row.pendingBalance, available: row.availableBalance, locked: row.lockedBalance },
    ]),
  );

  const at = options.at ?? now();
  const rows: Array<typeof walletLedgerEntries.$inferInsert> = [];
  for (const entry of pending) {
    const current = balances.get(entry.userId);
    if (!current) throw new Error("wallet row missing after insert");
    const next = applyEntry(current, entry);
    if (next[entry.bucket] < 0) throw new AppError("INSUFFICIENT_BALANCE", 409);
    balances.set(entry.userId, next);
    rows.push({
      userId: entry.userId,
      bucket: entry.bucket,
      direction: entry.direction,
      amount: entry.amount,
      balanceAfter: next[entry.bucket],
      entryType: entry.entryType,
      referenceType: entry.referenceType,
      referenceId: entry.referenceId,
      idempotencyKey: ledgerIdempotencyKey(entry),
      description: entry.description.slice(0, 200),
      createdBy: entry.createdBy ?? null,
      createdAt: at,
    });
  }
  await tx.insert(walletLedgerEntries).values(rows);
  for (const userId of userIds) {
    const next = balances.get(userId);
    if (!next) continue;
    await tx
      .update(wallets)
      .set({
        pendingBalance: next.pending,
        availableBalance: next.available,
        lockedBalance: next.locked,
        updatedAt: at,
      })
      .where(eq(wallets.userId, userId));
  }
  return rows.length;
}
