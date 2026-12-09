import { db } from "../../db/client";
import { logger } from "../../lib/logger";
import { bankCipher } from "./crypto";
import * as repository from "./repository";

const BATCH_SIZE = 200;

export type ReencryptResult = { accounts: number; withdrawals: number; activeVersion: number };

async function reencryptAccountBatch(activeVersion: number): Promise<number> {
  return db.transaction(async (tx) => {
    const rows = await repository.lockAccountsWithOldKey(tx, activeVersion, BATCH_SIZE);
    const cipher = bankCipher();
    for (const row of rows) {
      const next = cipher.reencrypt({
        ciphertext: Buffer.from(row.accountNumberEncrypted),
        iv: Buffer.from(row.accountNumberIv),
        keyVersion: row.encryptionKeyVersion,
      });
      await repository.updateAccountCiphertext(tx, row.id, {
        encrypted: next.ciphertext,
        iv: next.iv,
        keyVersion: next.keyVersion,
      });
    }
    return rows.length;
  });
}

async function reencryptWithdrawalBatch(activeVersion: number): Promise<number> {
  return db.transaction(async (tx) => {
    const rows = await repository.lockWithdrawalSnapshotsWithOldKey(tx, activeVersion, BATCH_SIZE);
    const cipher = bankCipher();
    for (const row of rows) {
      const snapshot = row.bankAccountSnapshot;
      const next = cipher.reencrypt({
        ciphertext: Buffer.from(snapshot.account_number_encrypted, "base64"),
        iv: Buffer.from(snapshot.account_number_iv, "base64"),
        keyVersion: snapshot.encryption_key_version,
      });
      await repository.updateWithdrawalSnapshot(tx, row.id, {
        ...snapshot,
        account_number_encrypted: next.ciphertext.toString("base64"),
        account_number_iv: next.iv.toString("base64"),
        encryption_key_version: next.keyVersion,
      });
    }
    return rows.length;
  });
}

async function drain(run: () => Promise<number>): Promise<number> {
  let total = 0;
  for (;;) {
    const count = await run();
    total += count;
    if (count < BATCH_SIZE) return total;
  }
}

export async function reencryptBankData(): Promise<ReencryptResult> {
  const activeVersion = bankCipher().activeVersion;
  const accounts = await drain(() => reencryptAccountBatch(activeVersion));
  const withdrawals = await drain(() => reencryptWithdrawalBatch(activeVersion));
  if (accounts > 0 || withdrawals > 0) {
    logger.security("bank_data_reencrypted", { accounts, withdrawals, key_version: activeVersion });
  }
  return { accounts, withdrawals, activeVersion };
}
