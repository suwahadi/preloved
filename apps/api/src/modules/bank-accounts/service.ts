import { addHours, findPayoutChannel, toWibIso } from "@preloved/shared";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "../../db/client";
import { bankAccounts } from "../../db/schema";
import { appLink } from "../../lib/app-url";
import { type Effect, emailEffect, runEffects, securityNoticeEffect } from "../../lib/effects";
import { conflict, fieldError, notFound, unprocessable } from "../../lib/errors";
import { logger } from "../../lib/logger";
import { now } from "../../lib/time/clock";
import { getSettings } from "../settings/service";
import { sealAccountNumber } from "./crypto";
import * as repository from "./repository";
import type { BankAccount, BankAccountBody, BankAccountPatchBody } from "./schemas";

export const MAX_BANK_ACCOUNTS = 10;

export function presentBankAccount(row: repository.BankAccountRow, at: Date = now()): BankAccount {
  return {
    id: row.id,
    bank_code: row.bankCode,
    bank_name: row.bankName,
    account_holder_name: row.accountHolderName,
    account_number_last4: row.accountNumberLast4,
    is_default: row.isDefault,
    is_verified: row.isVerified,
    usable_after: toWibIso(row.usableAfter),
    usable: row.usableAfter.getTime() <= at.getTime(),
    created_at: toWibIso(row.createdAt),
  };
}

function channelName(code: string): string {
  const channel = findPayoutChannel(code);
  if (!channel) throw fieldError("bank_code", "Bank tidak dikenal.");
  return channel.name;
}

function changedEffects(userId: string, row: repository.BankAccountRow): Effect[] {
  return [
    emailEffect(userId, "bank_account_changed", {
      bank_name: row.bankName,
      last4: row.accountNumberLast4,
      url: appLink("/account/bank-accounts"),
    }),
    securityNoticeEffect(
      userId,
      "Rekening bank diubah",
      `Rekening ${row.bankName} akhiran ${row.accountNumberLast4} baru saja disimpan. Jika bukan kamu, segera ganti password.`,
      "/account/bank-accounts",
    ),
  ];
}

export async function listBankAccounts(userId: string): Promise<BankAccount[]> {
  const at = now();
  return (await repository.listAccounts(userId)).map((row) => presentBankAccount(row, at));
}

export async function createBankAccount(userId: string, body: BankAccountBody): Promise<BankAccount> {
  const settings = await getSettings();
  const sealed = sealAccountNumber(body.account_number);
  const bankName = channelName(body.bank_code);
  const row = await db.transaction(async (tx) => {
    await repository.lockUser(tx, userId);
    const existing = await repository.listAccounts(userId, tx);
    if (existing.length >= MAX_BANK_ACCOUNTS) throw unprocessable("BANK_ACCOUNT_LIMIT");
    if (await repository.findByHmac(userId, sealed.hmac, null, tx)) throw conflict("BANK_ACCOUNT_EXISTS");
    const isDefault = existing.length === 0 || body.is_default === true;
    if (isDefault) await repository.clearDefault(tx, userId);
    const at = now();
    const [inserted] = await tx
      .insert(bankAccounts)
      .values({
        userId,
        bankCode: body.bank_code,
        bankName,
        accountNumberEncrypted: sealed.encrypted,
        accountNumberIv: sealed.iv,
        encryptionKeyVersion: sealed.keyVersion,
        accountNumberLast4: sealed.last4,
        accountNumberHmac: sealed.hmac,
        accountHolderName: body.account_holder_name,
        isDefault,
        usableAfter: addHours(at, settings.bank_account_cooldown_hours),
        createdAt: at,
        updatedAt: at,
      })
      .returning();
    if (!inserted) throw new Error("bank account insert failed");
    return inserted;
  });
  await runEffects(changedEffects(userId, row));
  logger.security("bank_account_created", { user_id: userId, bank_account_id: row.id });
  return presentBankAccount(row);
}

export async function updateBankAccount(
  userId: string,
  id: string,
  body: BankAccountPatchBody,
): Promise<BankAccount> {
  const settings = await getSettings();
  const sealed = body.account_number ? sealAccountNumber(body.account_number) : null;
  const result = await db.transaction(async (tx) => {
    await repository.lockUser(tx, userId);
    const current = await repository.findAccount(userId, id, tx);
    if (!current) throw notFound();
    const at = now();
    const patch: Partial<typeof bankAccounts.$inferInsert> = { updatedAt: at };
    const dataChanged =
      (body.bank_code !== undefined && body.bank_code !== current.bankCode) ||
      (body.account_holder_name !== undefined && body.account_holder_name !== current.accountHolderName) ||
      (sealed !== null && sealed.hmac !== current.accountNumberHmac);
    if (dataChanged) {
      if (await repository.hasActiveWithdrawal(current.id, tx)) throw conflict("BANK_ACCOUNT_IN_USE");
      if (sealed) {
        if (await repository.findByHmac(userId, sealed.hmac, current.id, tx)) {
          throw conflict("BANK_ACCOUNT_EXISTS");
        }
        patch.accountNumberEncrypted = sealed.encrypted;
        patch.accountNumberIv = sealed.iv;
        patch.encryptionKeyVersion = sealed.keyVersion;
        patch.accountNumberLast4 = sealed.last4;
        patch.accountNumberHmac = sealed.hmac;
      }
      if (body.bank_code) {
        patch.bankCode = body.bank_code;
        patch.bankName = channelName(body.bank_code);
      }
      if (body.account_holder_name) patch.accountHolderName = body.account_holder_name;
      patch.isVerified = false;
      patch.verifiedBy = null;
      patch.verifiedAt = null;
      patch.usableAfter = addHours(at, settings.bank_account_cooldown_hours);
    }
    if (body.is_default && !current.isDefault) {
      await repository.clearDefault(tx, userId);
      patch.isDefault = true;
    }
    const [updated] = await tx
      .update(bankAccounts)
      .set(patch)
      .where(eq(bankAccounts.id, current.id))
      .returning();
    if (!updated) throw new Error("bank account update failed");
    return { row: updated, dataChanged };
  });
  if (result.dataChanged) {
    await runEffects(changedEffects(userId, result.row));
    logger.security("bank_account_changed", { user_id: userId, bank_account_id: result.row.id });
  }
  return presentBankAccount(result.row);
}

export async function deleteBankAccount(userId: string, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    await repository.lockUser(tx, userId);
    const current = await repository.findAccount(userId, id, tx);
    if (!current) throw notFound();
    if (await repository.hasActiveWithdrawal(current.id, tx)) throw conflict("BANK_ACCOUNT_IN_USE");
    const at = now();
    await tx
      .update(bankAccounts)
      .set({ deletedAt: at, isDefault: false, updatedAt: at })
      .where(eq(bankAccounts.id, current.id));
    if (current.isDefault) {
      const [next] = await tx
        .select({ id: bankAccounts.id })
        .from(bankAccounts)
        .where(and(eq(bankAccounts.userId, userId), isNull(bankAccounts.deletedAt)))
        .orderBy(desc(bankAccounts.createdAt))
        .limit(1);
      if (next) await tx.update(bankAccounts).set({ isDefault: true }).where(eq(bankAccounts.id, next.id));
    }
  });
  logger.security("bank_account_deleted", { user_id: userId, bank_account_id: id });
}
