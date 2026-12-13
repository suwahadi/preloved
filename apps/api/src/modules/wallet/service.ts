import {
  formatRupiah,
  startOfWibDay,
  toWibIso,
  toWibIsoOrNull,
  withdrawalStatusLabels,
} from "@preloved/shared";
import { db } from "../../db/client";
import { isUniqueViolation } from "../../db/errors";
import { type BankAccountSnapshot, withdrawals } from "../../db/schema";
import { appLink } from "../../lib/app-url";
import { sha256Hex } from "../../lib/crypto";
import { type Effect, emailEffect, notifyEffectOf, runEffects } from "../../lib/effects";
import { conflict, forbidden, notFound, tooManyRequests, unprocessable } from "../../lib/errors";
import { idempotent } from "../../lib/idempotency";
import { logger } from "../../lib/logger";
import { privateMediaUrl } from "../../lib/media/urls";
import { decodeCursor, encodeCursor, offsetMeta } from "../../lib/openapi";
import { DAY, hitRateLimit, peekRateLimit } from "../../lib/rate-limit";
import { now } from "../../lib/time/clock";
import * as bankRepository from "../bank-accounts/repository";
import { getSettings } from "../settings/service";
import { postLedgerEntries } from "./ledger";
import * as repository from "./repository";
import type {
  LedgerEntry,
  LedgerQuery,
  Wallet,
  Withdrawal,
  WithdrawalBody,
  WithdrawalsQuery,
} from "./schemas";

export const WITHDRAWALS_PATH = "/account/wallet/withdrawals";
const WITHDRAWALS_PER_DAY = 5;

export function presentWithdrawal(row: repository.WithdrawalRow): Withdrawal {
  const snapshot = row.bankAccountSnapshot;
  return {
    id: row.id,
    amount: row.amount,
    admin_fee: row.adminFee,
    net_amount: row.netAmount,
    status: row.status,
    bank_account: {
      bank_code: snapshot.bank_code,
      bank_name: snapshot.bank_name,
      account_holder_name: snapshot.account_holder_name,
      account_number_last4: snapshot.account_number_last4,
    },
    rejection_reason: row.rejectionReason,
    has_proof: row.proofMediaId !== null,
    proof_url: row.proofMediaId ? privateMediaUrl(row.proofMediaId, "large") : null,
    processing_started_at: toWibIsoOrNull(row.processingStartedAt),
    processed_at: toWibIsoOrNull(row.processedAt),
    created_at: toWibIso(row.createdAt),
  };
}

export function withdrawalEffects(row: repository.WithdrawalRow, note: string | null = null): Effect[] {
  const label = withdrawalStatusLabels[row.status];
  const amount = formatRupiah(row.amount);
  const snapshot = row.bankAccountSnapshot;
  return [
    emailEffect(row.userId, "withdrawal_status", {
      status_label: label.toLowerCase(),
      amount,
      bank_name: snapshot.bank_name,
      last4: snapshot.account_number_last4,
      note,
      url: appLink(WITHDRAWALS_PATH),
    }),
    notifyEffectOf([
      {
        userId: row.userId,
        type: "withdrawal",
        title: `Penarikan ${label.toLowerCase()}`,
        body: `Penarikan ${amount} ke ${snapshot.bank_name} •••• ${snapshot.account_number_last4}.`,
        data: { url: WITHDRAWALS_PATH, withdrawal_id: row.id },
      },
    ]),
  ];
}

export async function getWallet(userId: string): Promise<Wallet> {
  const settings = await getSettings();
  const [balances, withdrawnToday, active, sales] = await Promise.all([
    repository.findWallet(userId),
    repository.withdrawnSince(userId, startOfWibDay(now())),
    repository.hasActiveWithdrawal(userId),
    repository.completedSales(userId),
  ]);
  return {
    ...balances,
    total_earnings: sales.total,
    completed_sales: sales.count,
    rules: {
      min_withdrawal: settings.min_withdrawal_idr,
      admin_fee: settings.withdrawal_admin_fee_idr,
      max_daily: settings.max_daily_withdrawal_idr,
      withdrawn_today: withdrawnToday,
      has_active_withdrawal: active,
    },
  };
}

type LedgerCursor = { t: string; i: string };

export async function listLedger(
  userId: string,
  query: LedgerQuery,
): Promise<{ data: LedgerEntry[]; meta: { next_cursor: string | null; limit: number } }> {
  const cursor = decodeCursor<LedgerCursor>(query.cursor);
  const rows = await repository.listLedger(userId, {
    bucket: query.bucket,
    cursor: cursor && typeof cursor.t === "string" && typeof cursor.i === "string" ? cursor : null,
    limit: query.limit,
  });
  const page = rows.slice(0, query.limit);
  const last = page.at(-1);
  return {
    data: page.map((row) => ({
      id: row.id,
      bucket: row.bucket,
      direction: row.direction,
      amount: Number(row.amount),
      balance_after: Number(row.balance_after),
      entry_type: row.entry_type as LedgerEntry["entry_type"],
      reference_type: row.reference_type,
      reference_id: row.reference_id,
      order_number: row.order_number,
      description: row.description,
      created_at: toWibIso(row.created_at),
    })),
    meta: {
      next_cursor:
        rows.length > query.limit && last
          ? encodeCursor({ t: new Date(last.created_at).toISOString(), i: last.id })
          : null,
      limit: query.limit,
    },
  };
}

export async function listWithdrawals(userId: string, query: WithdrawalsQuery) {
  const { rows, total } = await repository.listUserWithdrawals(userId, query.page, query.limit);
  return { data: rows.map(presentWithdrawal), meta: offsetMeta(query.page, query.limit, total) };
}

function withdrawalKey(userId: string, key: string): string {
  return sha256Hex(`${userId}:${key}`);
}

export async function requestWithdrawal(
  userId: string,
  key: string,
  body: WithdrawalBody,
): Promise<{ withdrawal: Withdrawal; replayed: boolean }> {
  const settings = await getSettings();
  if (peekRateLimit("withdrawal-create", userId) >= WITHDRAWALS_PER_DAY) {
    throw tooManyRequests(DAY / 1000);
  }
  let result: { replayed: boolean; value: { id: string } };
  try {
    result = await db.transaction((tx) =>
      idempotent(tx, { userId, scope: "wallet.withdrawal", key, request: body }, async () => {
        await bankRepository.lockUser(tx, userId);
        const account = await bankRepository.findAccount(userId, body.bank_account_id, tx);
        if (!account) throw notFound("Rekening tidak ditemukan.");
        const at = now();
        if (account.usableAfter.getTime() > at.getTime()) throw forbidden("BANK_ACCOUNT_COOLDOWN");
        if (body.amount < settings.min_withdrawal_idr) throw unprocessable("WITHDRAWAL_BELOW_MINIMUM");
        const adminFee = settings.withdrawal_admin_fee_idr;
        if (body.amount - adminFee <= 0) throw unprocessable("WITHDRAWAL_NET_INVALID");
        if (await repository.hasActiveWithdrawal(userId, tx)) throw conflict("WITHDRAWAL_ACTIVE_EXISTS");
        if (settings.max_daily_withdrawal_idr !== null) {
          const today = await repository.withdrawnSince(userId, startOfWibDay(at), tx);
          if (today + body.amount > settings.max_daily_withdrawal_idr) {
            throw unprocessable("WITHDRAWAL_DAILY_LIMIT");
          }
        }
        const balances = await repository.findWallet(userId, tx);
        if (balances.available < body.amount) throw conflict("INSUFFICIENT_BALANCE");
        const snapshot: BankAccountSnapshot = {
          bank_code: account.bankCode,
          bank_name: account.bankName,
          account_holder_name: account.accountHolderName,
          account_number_last4: account.accountNumberLast4,
          account_number_encrypted: Buffer.from(account.accountNumberEncrypted).toString("base64"),
          account_number_iv: Buffer.from(account.accountNumberIv).toString("base64"),
          encryption_key_version: account.encryptionKeyVersion,
        };
        const [inserted] = await tx
          .insert(withdrawals)
          .values({
            userId,
            bankAccountId: account.id,
            bankAccountSnapshot: snapshot,
            amount: body.amount,
            adminFee,
            netAmount: body.amount - adminFee,
            status: "requested",
            idempotencyKey: withdrawalKey(userId, key),
            createdAt: at,
            updatedAt: at,
          })
          .returning();
        if (!inserted) throw new Error("withdrawal insert failed");
        const description = `Penarikan ke ${account.bankName} •••• ${account.accountNumberLast4}`;
        await postLedgerEntries(tx, [
          {
            userId,
            bucket: "available",
            direction: "debit",
            amount: body.amount,
            entryType: "withdrawal_lock",
            referenceType: "withdrawal",
            referenceId: inserted.id,
            description,
          },
          {
            userId,
            bucket: "locked",
            direction: "credit",
            amount: body.amount,
            entryType: "withdrawal_lock",
            referenceType: "withdrawal",
            referenceId: inserted.id,
            description,
          },
        ]);
        return { id: inserted.id };
      }),
    );
  } catch (error) {
    if (isUniqueViolation(error)) throw conflict("IDEMPOTENCY_CONFLICT");
    throw error;
  }
  const row = await repository.findWithdrawal(result.value.id);
  if (!row) throw notFound();
  if (!result.replayed) {
    hitRateLimit("withdrawal-create", userId, WITHDRAWALS_PER_DAY, DAY);
    logger.security("withdrawal_requested", { user_id: userId, withdrawal_id: row.id, amount: row.amount });
    await runEffects(withdrawalEffects(row));
  }
  return { withdrawal: presentWithdrawal(row), replayed: result.replayed };
}
