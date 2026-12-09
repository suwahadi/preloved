import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { type DbExecutor, db, type Transaction } from "../../db/client";
import {
  bankAccounts,
  oauthAccounts,
  priceOffers,
  productImages,
  sessions,
  userAddresses,
  users,
  userTokens,
  withdrawals,
} from "../../db/schema";

export type DeletionBlockers = { active_orders: number; active_withdrawals: number; wallet_balance: number };

export async function deletionBlockers(userId: string, executor: DbExecutor = db): Promise<DeletionBlockers> {
  const rows = (await executor.execute(sql`
    select
      (select count(*)::int from orders
        where (buyer_id = ${userId} or seller_id = ${userId})
          and status in ('pending_payment', 'paid', 'shipped', 'disputed')) as active_orders,
      (select count(*)::int from withdrawals
        where user_id = ${userId} and status in ('requested', 'processing')) as active_withdrawals,
      coalesce((select pending_balance + available_balance + locked_balance from wallets
        where user_id = ${userId}), 0)::bigint as wallet_balance
  `)) as unknown as Array<{ active_orders: number; active_withdrawals: number; wallet_balance: string }>;
  const row = rows[0];
  return {
    active_orders: row?.active_orders ?? 0,
    active_withdrawals: row?.active_withdrawals ?? 0,
    wallet_balance: Number(row?.wallet_balance ?? 0),
  };
}

export async function lockUserAndWallet(tx: Transaction, userId: string) {
  const [user] = await tx.select().from(users).where(eq(users.id, userId)).for("update");
  await tx.execute(sql`select user_id from wallets where user_id = ${userId} for update`);
  return user;
}

export async function findCredentials(userId: string): Promise<{ passwordHash: string | null } | undefined> {
  const [row] = await db
    .select({ passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return row;
}

export async function sessionCreatedAt(sessionId: string): Promise<Date | null> {
  const [row] = await db
    .select({ createdAt: sessions.createdAt })
    .from(sessions)
    .where(eq(sessions.id, sessionId))
    .limit(1);
  return row?.createdAt ?? null;
}

export async function removeListingImages(tx: Transaction, productIds: string[]): Promise<string[]> {
  if (productIds.length === 0) return [];
  const rows = await tx
    .delete(productImages)
    .where(inArray(productImages.productId, productIds))
    .returning({ mediaId: productImages.mediaId });
  return rows.map((row) => row.mediaId);
}

export async function expireBuyerOffers(tx: Transaction, userId: string): Promise<void> {
  await tx
    .update(priceOffers)
    .set({ status: "expired", respondedAt: sql`now()` })
    .where(and(eq(priceOffers.buyerId, userId), eq(priceOffers.status, "pending")));
}

export async function scrubBankAccounts(tx: Transaction, userId: string, at: Date): Promise<void> {
  const used = tx
    .select({ id: withdrawals.bankAccountId })
    .from(withdrawals)
    .where(eq(withdrawals.userId, userId));
  await tx
    .delete(bankAccounts)
    .where(and(eq(bankAccounts.userId, userId), sql`${bankAccounts.id} not in (${used})`));
  await tx
    .update(bankAccounts)
    .set({ isDefault: false, deletedAt: at, updatedAt: at })
    .where(and(eq(bankAccounts.userId, userId), isNull(bankAccounts.deletedAt)));
}

export async function removePersonalRecords(tx: Transaction, userId: string): Promise<void> {
  await tx.delete(userAddresses).where(eq(userAddresses.userId, userId));
  await tx.delete(oauthAccounts).where(eq(oauthAccounts.userId, userId));
  await tx.delete(userTokens).where(eq(userTokens.userId, userId));
  await tx.delete(sessions).where(eq(sessions.userId, userId));
}

export async function anonymizeUser(tx: Transaction, userId: string, at: Date): Promise<void> {
  await tx
    .update(users)
    .set({
      name: "Pengguna Dihapus",
      email: `deleted+${userId}@invalid.local`,
      username: null,
      phone: null,
      avatarMediaId: null,
      bio: null,
      passwordHash: null,
      status: "deleted",
      suspendedReason: null,
      vacationStartsAt: null,
      vacationEndsAt: null,
      emailOffersEnabled: false,
      emailChatEnabled: false,
      updatedAt: at,
    })
    .where(eq(users.id, userId));
}
