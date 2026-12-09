import { formatRupiah, type WithdrawalStatus } from "@preloved/shared";
import { eq } from "drizzle-orm";
import { db } from "../../db/client";
import { bankAccounts, mediaObjects, withdrawals } from "../../db/schema";
import { runEffects } from "../../lib/effects";
import { invalidTransition, notFound } from "../../lib/errors";
import { idempotent } from "../../lib/idempotency";
import { offsetMeta } from "../../lib/openapi";
import { now } from "../../lib/time/clock";
import { writeAuditLog } from "../admin/audit";
import { openSnapshotAccountNumber } from "../bank-accounts/crypto";
import * as bankRepository from "../bank-accounts/repository";
import { discardStoredMedia, type StoredMedia, storeImage } from "../media/service";
import { notify } from "../notifications/service";
import { postLedgerEntries } from "./ledger";
import { presentRun, runWalletReconciliation } from "./reconcile";
import * as repository from "./repository";
import type {
  AdjustmentBody,
  AdjustmentResult,
  AdminWithdrawal,
  AdminWithdrawalDetail,
  ReconciliationRun,
} from "./schemas";
import { presentWithdrawal, withdrawalEffects } from "./service";

export type AdminContext = { adminId: string; ipAddress: string; userAgent: string | null };

export async function listReconciliationRuns(query: { page: number; limit: number }) {
  const { rows, total } = await repository.listReconciliationRuns(query.page, query.limit);
  return { data: rows.map(presentRun), meta: offsetMeta(query.page, query.limit, total) };
}

export async function runReconciliation(context: AdminContext): Promise<ReconciliationRun> {
  const run = await runWalletReconciliation();
  await writeAuditLog({
    ...context,
    action: "reconciliation.run",
    targetType: "reconciliation_run",
    targetId: run.id,
    after: { status: run.status },
  });
  return run;
}

async function presentAdminWithdrawal(row: repository.AdminWithdrawalRow): Promise<AdminWithdrawal> {
  const [sharedOwners, previousCompleted] = await Promise.all([
    bankRepository.sharedHmacOwners(row.accountNumberHmac, row.userId),
    repository.countCompletedToAccount(row.bankAccountId, row.id),
  ]);
  return {
    ...presentWithdrawal(row),
    user: { id: row.userId, name: row.userName, email: row.userEmail, username: row.username },
    bank_account_id: row.bankAccountId,
    bank_account_verified: row.bankAccountVerified,
    shared_account_owners: sharedOwners,
    first_withdrawal_to_account: previousCompleted === 0,
    processed_by: row.processedBy,
  };
}

export async function listAdminWithdrawals(query: {
  status?: WithdrawalStatus;
  page: number;
  limit: number;
}) {
  const { rows, total } = await repository.listAdminWithdrawals(query.status, query.page, query.limit);
  return {
    data: await Promise.all(rows.map(presentAdminWithdrawal)),
    meta: offsetMeta(query.page, query.limit, total),
  };
}

async function loadAdminWithdrawal(id: string): Promise<repository.AdminWithdrawalRow> {
  const [row] = await repository.findAdminWithdrawals([id]);
  if (!row) throw notFound();
  return row;
}

export async function getAdminWithdrawal(context: AdminContext, id: string): Promise<AdminWithdrawalDetail> {
  const row = await loadAdminWithdrawal(id);
  const accountNumber = openSnapshotAccountNumber(row.bankAccountSnapshot);
  await writeAuditLog({
    ...context,
    action: "withdrawal.view_account_number",
    targetType: "withdrawal",
    targetId: row.id,
    after: { bank_account_id: row.bankAccountId },
  });
  return {
    ...(await presentAdminWithdrawal(row)),
    account_number: accountNumber,
    wallet: await repository.findWallet(row.userId),
  };
}

export async function processWithdrawal(
  context: AdminContext,
  id: string,
  reason: string | null,
): Promise<AdminWithdrawal> {
  const updated = await db.transaction(async (tx) => {
    const current = await repository.lockWithdrawal(tx, id);
    if (!current) throw notFound();
    if (current.status !== "requested") throw invalidTransition();
    const at = now();
    const [row] = await tx
      .update(withdrawals)
      .set({ status: "processing", processedBy: context.adminId, processingStartedAt: at, updatedAt: at })
      .where(eq(withdrawals.id, id))
      .returning();
    if (!row) throw new Error("withdrawal update failed");
    await writeAuditLog(
      {
        ...context,
        action: "withdrawal.process",
        targetType: "withdrawal",
        targetId: id,
        before: { status: current.status },
        after: { status: row.status },
        reason,
      },
      tx,
    );
    return row;
  });
  await runEffects(withdrawalEffects(updated));
  return presentAdminWithdrawal(await loadAdminWithdrawal(updated.id));
}

export async function completeWithdrawal(
  context: AdminContext,
  id: string,
  proof: Uint8Array,
): Promise<AdminWithdrawal> {
  const existing = await repository.findWithdrawal(id);
  if (!existing) throw notFound();
  if (existing.status !== "processing") throw invalidTransition();
  const stored: StoredMedia = await storeImage({
    bytes: proof,
    bucket: "private",
    purpose: "withdrawal_proof",
    uploadedBy: context.adminId,
    keyPrefix: (mediaId) => `withdrawals/${id}/${mediaId}`,
  });
  let updated: repository.WithdrawalRow;
  try {
    updated = await db.transaction(async (tx) => {
      const current = await repository.lockWithdrawal(tx, id);
      if (!current) throw notFound();
      if (current.status !== "processing") throw invalidTransition();
      await tx.insert(mediaObjects).values(stored);
      const at = now();
      const [row] = await tx
        .update(withdrawals)
        .set({
          status: "completed",
          proofMediaId: stored.id,
          processedBy: context.adminId,
          processedAt: at,
          updatedAt: at,
        })
        .where(eq(withdrawals.id, id))
        .returning();
      if (!row) throw new Error("withdrawal update failed");
      await postLedgerEntries(tx, [
        {
          userId: row.userId,
          bucket: "locked",
          direction: "debit",
          amount: row.amount,
          entryType: "withdrawal_paid",
          referenceType: "withdrawal",
          referenceId: row.id,
          description: `Penarikan ${formatRupiah(row.netAmount)} sudah ditransfer`,
          createdBy: context.adminId,
        },
      ]);
      await writeAuditLog(
        {
          ...context,
          action: "withdrawal.complete",
          targetType: "withdrawal",
          targetId: id,
          before: { status: current.status },
          after: { status: row.status, proof_media_id: stored.id },
        },
        tx,
      );
      return row;
    });
  } catch (error) {
    await discardStoredMedia(stored);
    throw error;
  }
  await runEffects(withdrawalEffects(updated));
  return presentAdminWithdrawal(await loadAdminWithdrawal(updated.id));
}

export async function rejectWithdrawal(
  context: AdminContext,
  id: string,
  reason: string,
): Promise<AdminWithdrawal> {
  const updated = await db.transaction(async (tx) => {
    const current = await repository.lockWithdrawal(tx, id);
    if (!current) throw notFound();
    if (current.status !== "requested" && current.status !== "processing") throw invalidTransition();
    const at = now();
    const [row] = await tx
      .update(withdrawals)
      .set({
        status: "rejected",
        rejectionReason: reason,
        processedBy: context.adminId,
        processedAt: at,
        updatedAt: at,
      })
      .where(eq(withdrawals.id, id))
      .returning();
    if (!row) throw new Error("withdrawal update failed");
    const description = "Penarikan ditolak, dana dikembalikan";
    await postLedgerEntries(tx, [
      {
        userId: row.userId,
        bucket: "locked",
        direction: "debit",
        amount: row.amount,
        entryType: "withdrawal_refund",
        referenceType: "withdrawal",
        referenceId: row.id,
        description,
        createdBy: context.adminId,
      },
      {
        userId: row.userId,
        bucket: "available",
        direction: "credit",
        amount: row.amount,
        entryType: "withdrawal_refund",
        referenceType: "withdrawal",
        referenceId: row.id,
        description,
        createdBy: context.adminId,
      },
    ]);
    await writeAuditLog(
      {
        ...context,
        action: "withdrawal.reject",
        targetType: "withdrawal",
        targetId: id,
        before: { status: current.status },
        after: { status: row.status },
        reason,
      },
      tx,
    );
    return row;
  });
  await runEffects(withdrawalEffects(updated, `Alasan: ${reason}`));
  return presentAdminWithdrawal(await loadAdminWithdrawal(updated.id));
}

export async function verifyBankAccount(
  context: AdminContext,
  id: string,
  reason: string | null,
): Promise<{ id: string; is_verified: boolean }> {
  return db.transaction(async (tx) => {
    const account = await bankRepository.findAccountById(id, tx);
    if (!account || account.deletedAt) throw notFound();
    if (!account.isVerified) {
      const at = now();
      await tx
        .update(bankAccounts)
        .set({ isVerified: true, verifiedBy: context.adminId, verifiedAt: at, updatedAt: at })
        .where(eq(bankAccounts.id, id));
      await writeAuditLog(
        {
          ...context,
          action: "bank_account.verify",
          targetType: "bank_account",
          targetId: id,
          before: { is_verified: false },
          after: { is_verified: true },
          reason,
        },
        tx,
      );
    }
    return { id, is_verified: true };
  });
}

export async function adjustWallet(
  context: AdminContext,
  userId: string,
  key: string,
  body: AdjustmentBody,
): Promise<{ result: AdjustmentResult; replayed: boolean }> {
  const outcome = await db.transaction((tx) =>
    idempotent(
      tx,
      { userId: context.adminId, scope: "admin.wallet-adjustment", key, request: { userId, ...body } },
      async () => {
        await bankRepository.lockUser(tx, userId);
        const user = await tx.query.users.findFirst({
          where: (users, { eq: equals }) => equals(users.id, userId),
        });
        if (!user) throw notFound();
        const adjustmentId = Bun.randomUUIDv7();
        const before = await repository.findWallet(userId, tx);
        await postLedgerEntries(tx, [
          {
            userId,
            bucket: body.bucket,
            direction: body.direction,
            amount: body.amount,
            entryType: "adjustment",
            referenceType: "adjustment",
            referenceId: adjustmentId,
            description: `Koreksi admin: ${body.reason}`,
            createdBy: context.adminId,
          },
        ]);
        const after = await repository.findWallet(userId, tx);
        await writeAuditLog(
          {
            ...context,
            action: "wallet.adjust",
            targetType: "user",
            targetId: userId,
            before,
            after: {
              ...after,
              adjustment_id: adjustmentId,
              bucket: body.bucket,
              direction: body.direction,
              amount: body.amount,
            },
            reason: body.reason,
          },
          tx,
        );
        const result: AdjustmentResult = {
          adjustment_id: adjustmentId,
          user_id: userId,
          bucket: body.bucket,
          direction: body.direction,
          amount: body.amount,
          wallet: after,
        };
        return result;
      },
    ),
  );
  if (!outcome.replayed) {
    await notify([
      {
        userId,
        type: "wallet",
        title: "Saldo dikoreksi admin",
        body: `${body.direction === "credit" ? "Penambahan" : "Pengurangan"} ${formatRupiah(body.amount)}. Alasan: ${body.reason}`,
        data: { url: "/account/wallet" },
      },
    ]);
  }
  return { result: outcome.value, replayed: outcome.replayed };
}
