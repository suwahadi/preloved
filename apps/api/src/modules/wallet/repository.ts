import type { WalletBucket, WithdrawalStatus } from "@preloved/shared";
import { and, count, desc, eq, gte, inArray, ne, sql } from "drizzle-orm";
import { type DbExecutor, db, type Transaction } from "../../db/client";
import { bankAccounts, orders, reconciliationRuns, users, wallets, withdrawals } from "../../db/schema";

export type WithdrawalRow = typeof withdrawals.$inferSelect;
export type WalletBalances = { pending: number; available: number; locked: number };

export async function findWallet(userId: string, executor: DbExecutor = db): Promise<WalletBalances> {
  const [row] = await executor.select().from(wallets).where(eq(wallets.userId, userId)).limit(1);
  return {
    pending: row?.pendingBalance ?? 0,
    available: row?.availableBalance ?? 0,
    locked: row?.lockedBalance ?? 0,
  };
}

export type LedgerRow = {
  id: string;
  bucket: WalletBucket;
  direction: "credit" | "debit";
  amount: string;
  balance_after: string;
  entry_type: string;
  reference_type: string;
  reference_id: string;
  order_number: string | null;
  description: string;
  created_at: string;
};

export async function listLedger(
  userId: string,
  options: { bucket?: WalletBucket; cursor: { t: string; i: string } | null; limit: number },
): Promise<LedgerRow[]> {
  const bucketFilter = options.bucket ? sql`and e.bucket = ${options.bucket}` : sql``;
  const cursorFilter = options.cursor
    ? sql`and (e.created_at, e.id) < (${options.cursor.t}::timestamptz, ${options.cursor.i}::uuid)`
    : sql``;
  return (await db.execute(sql`
    select e.id, e.bucket, e.direction, e.amount, e.balance_after, e.entry_type, e.reference_type,
      e.reference_id, o.order_number, e.description, e.created_at
    from wallet_ledger_entries e
    left join orders o on e.reference_type = 'order' and o.id = e.reference_id
    where e.user_id = ${userId} ${bucketFilter} ${cursorFilter}
    order by e.created_at desc, e.id desc
    limit ${options.limit + 1}
  `)) as unknown as LedgerRow[];
}

export async function listUserWithdrawals(
  userId: string,
  page: number,
  limit: number,
): Promise<{ rows: WithdrawalRow[]; total: number }> {
  const where = eq(withdrawals.userId, userId);
  const [rows, [totals]] = await Promise.all([
    db
      .select()
      .from(withdrawals)
      .where(where)
      .orderBy(desc(withdrawals.createdAt))
      .limit(limit)
      .offset((page - 1) * limit),
    db.select({ total: count() }).from(withdrawals).where(where),
  ]);
  return { rows, total: totals?.total ?? 0 };
}

export async function findWithdrawalByKey(
  key: string,
  executor: DbExecutor = db,
): Promise<WithdrawalRow | undefined> {
  const [row] = await executor.select().from(withdrawals).where(eq(withdrawals.idempotencyKey, key)).limit(1);
  return row;
}

export async function lockWithdrawal(tx: Transaction, id: string): Promise<WithdrawalRow | undefined> {
  const [row] = await tx.select().from(withdrawals).where(eq(withdrawals.id, id)).limit(1).for("update");
  return row;
}

export async function findWithdrawal(id: string): Promise<WithdrawalRow | undefined> {
  const [row] = await db.select().from(withdrawals).where(eq(withdrawals.id, id)).limit(1);
  return row;
}

export async function hasActiveWithdrawal(userId: string, executor: DbExecutor = db): Promise<boolean> {
  const [row] = await executor
    .select({ id: withdrawals.id })
    .from(withdrawals)
    .where(and(eq(withdrawals.userId, userId), inArray(withdrawals.status, ["requested", "processing"])))
    .limit(1);
  return Boolean(row);
}

export async function completedSales(
  userId: string,
  executor: DbExecutor = db,
): Promise<{ total: number; count: number }> {
  const [row] = await executor
    .select({
      total: sql<string>`coalesce(sum(${orders.sellerNetAmount}), 0)`,
      count: count(),
    })
    .from(orders)
    .where(and(eq(orders.sellerId, userId), eq(orders.status, "completed")));
  return { total: Number(row?.total ?? 0), count: Number(row?.count ?? 0) };
}

export async function withdrawnSince(
  userId: string,
  since: Date,
  executor: DbExecutor = db,
): Promise<number> {
  const [row] = await executor
    .select({ total: sql<string>`coalesce(sum(${withdrawals.amount}), 0)` })
    .from(withdrawals)
    .where(
      and(
        eq(withdrawals.userId, userId),
        gte(withdrawals.createdAt, since),
        ne(withdrawals.status, "rejected"),
      ),
    );
  return Number(row?.total ?? 0);
}

export async function countCompletedToAccount(
  bankAccountId: string,
  exceptId: string,
  executor: DbExecutor = db,
): Promise<number> {
  const [row] = await executor
    .select({ total: count() })
    .from(withdrawals)
    .where(
      and(
        eq(withdrawals.bankAccountId, bankAccountId),
        eq(withdrawals.status, "completed"),
        ne(withdrawals.id, exceptId),
      ),
    );
  return row?.total ?? 0;
}

export type AdminWithdrawalRow = WithdrawalRow & {
  userName: string;
  userEmail: string;
  username: string | null;
  bankAccountVerified: boolean;
  accountNumberHmac: string;
};

export async function listAdminWithdrawals(
  status: WithdrawalStatus | undefined,
  page: number,
  limit: number,
): Promise<{ rows: AdminWithdrawalRow[]; total: number }> {
  const where = status ? sql`w.status = ${status}` : sql`true`;
  const order =
    status === "requested" || status === "processing" ? sql`w.created_at asc` : sql`w.created_at desc`;
  const rows = (await db.execute(sql`
    select w.id from withdrawals w where ${where} order by ${order} limit ${limit} offset ${(page - 1) * limit}
  `)) as unknown as Array<{ id: string }>;
  const [totals] = (await db.execute(
    sql`select count(*)::int as total from withdrawals w where ${where}`,
  )) as unknown as Array<{
    total: number;
  }>;
  const details = await findAdminWithdrawals(rows.map((row) => row.id));
  const byId = new Map(details.map((row) => [row.id, row]));
  return {
    rows: rows.map((row) => byId.get(row.id)).filter((row): row is AdminWithdrawalRow => Boolean(row)),
    total: totals?.total ?? 0,
  };
}

export async function findAdminWithdrawals(ids: string[]): Promise<AdminWithdrawalRow[]> {
  if (ids.length === 0) return [];
  const rows = await db
    .select({
      withdrawal: withdrawals,
      userName: users.name,
      userEmail: users.email,
      username: users.username,
      bankAccountVerified: bankAccounts.isVerified,
      accountNumberHmac: bankAccounts.accountNumberHmac,
    })
    .from(withdrawals)
    .innerJoin(users, eq(users.id, withdrawals.userId))
    .innerJoin(bankAccounts, eq(bankAccounts.id, withdrawals.bankAccountId))
    .where(inArray(withdrawals.id, ids));
  return rows.map((row) => ({
    ...row.withdrawal,
    userName: row.userName,
    userEmail: row.userEmail,
    username: row.username,
    bankAccountVerified: row.bankAccountVerified,
    accountNumberHmac: row.accountNumberHmac,
  }));
}

export async function listReconciliationRuns(
  page: number,
  limit: number,
): Promise<{ rows: Array<typeof reconciliationRuns.$inferSelect>; total: number }> {
  const [rows, [totals]] = await Promise.all([
    db
      .select()
      .from(reconciliationRuns)
      .orderBy(desc(reconciliationRuns.runAt))
      .limit(limit)
      .offset((page - 1) * limit),
    db.select({ total: count() }).from(reconciliationRuns),
  ]);
  return { rows, total: totals?.total ?? 0 };
}
