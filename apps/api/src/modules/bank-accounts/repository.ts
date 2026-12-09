import { and, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { type DbExecutor, db, type Transaction } from "../../db/client";
import { bankAccounts, withdrawals } from "../../db/schema";

export type BankAccountRow = typeof bankAccounts.$inferSelect;

const activeAccount = (userId: string) =>
  and(eq(bankAccounts.userId, userId), isNull(bankAccounts.deletedAt));

export async function listAccounts(userId: string, executor: DbExecutor = db): Promise<BankAccountRow[]> {
  return executor
    .select()
    .from(bankAccounts)
    .where(activeAccount(userId))
    .orderBy(desc(bankAccounts.isDefault), desc(bankAccounts.createdAt));
}

export async function findAccount(
  userId: string,
  id: string,
  executor: DbExecutor = db,
): Promise<BankAccountRow | undefined> {
  const [row] = await executor
    .select()
    .from(bankAccounts)
    .where(and(activeAccount(userId), eq(bankAccounts.id, id)))
    .limit(1);
  return row;
}

export async function findAccountById(
  id: string,
  executor: DbExecutor = db,
): Promise<BankAccountRow | undefined> {
  const [row] = await executor.select().from(bankAccounts).where(eq(bankAccounts.id, id)).limit(1);
  return row;
}

export async function lockUser(tx: Transaction, userId: string): Promise<void> {
  await tx.execute(sql`select id from users where id = ${userId} for update`);
}

export async function findByHmac(
  userId: string,
  hmac: string,
  exceptId: string | null,
  executor: DbExecutor = db,
): Promise<BankAccountRow | undefined> {
  const conditions = [activeAccount(userId), eq(bankAccounts.accountNumberHmac, hmac)];
  if (exceptId) conditions.push(ne(bankAccounts.id, exceptId));
  const [row] = await executor
    .select()
    .from(bankAccounts)
    .where(and(...conditions))
    .limit(1);
  return row;
}

export async function clearDefault(tx: Transaction, userId: string): Promise<void> {
  await tx
    .update(bankAccounts)
    .set({ isDefault: false })
    .where(and(activeAccount(userId), eq(bankAccounts.isDefault, true)));
}

export async function hasActiveWithdrawal(accountId: string, executor: DbExecutor = db): Promise<boolean> {
  const [row] = await executor
    .select({ id: withdrawals.id })
    .from(withdrawals)
    .where(
      and(eq(withdrawals.bankAccountId, accountId), inArray(withdrawals.status, ["requested", "processing"])),
    )
    .limit(1);
  return Boolean(row);
}

export async function sharedHmacOwners(
  hmac: string,
  userId: string,
  executor: DbExecutor = db,
): Promise<number> {
  const rows = await executor
    .selectDistinct({ userId: bankAccounts.userId })
    .from(bankAccounts)
    .where(and(eq(bankAccounts.accountNumberHmac, hmac), ne(bankAccounts.userId, userId)));
  return rows.length;
}
