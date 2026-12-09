import { getEnv } from "../../config/env";
import type { BankAccountSnapshot } from "../../db/schema";
import { FieldCipher, hmacSha256Hex } from "../../lib/crypto";

let cipher: FieldCipher | undefined;
let cipherSource: string | undefined;

export function bankCipher(): FieldCipher {
  const env = getEnv();
  const source = `${JSON.stringify(env.BANK_ENCRYPTION_KEYS)}:${env.BANK_ENCRYPTION_ACTIVE_VERSION}`;
  if (!cipher || cipherSource !== source) {
    cipher = new FieldCipher(env.BANK_ENCRYPTION_KEYS, env.BANK_ENCRYPTION_ACTIVE_VERSION);
    cipherSource = source;
  }
  return cipher;
}

export function accountNumberHmac(accountNumber: string): string {
  return hmacSha256Hex(Buffer.from(getEnv().BANK_HMAC_KEY, "base64"), accountNumber);
}

export type SealedAccountNumber = {
  encrypted: Buffer;
  iv: Buffer;
  keyVersion: number;
  last4: string;
  hmac: string;
};

export function sealAccountNumber(accountNumber: string): SealedAccountNumber {
  const value = bankCipher().encrypt(accountNumber);
  return {
    encrypted: value.ciphertext,
    iv: value.iv,
    keyVersion: value.keyVersion,
    last4: accountNumber.slice(-4),
    hmac: accountNumberHmac(accountNumber),
  };
}

export function openAccountNumber(row: {
  accountNumberEncrypted: Buffer;
  accountNumberIv: Buffer;
  encryptionKeyVersion: number;
}): string {
  return bankCipher().decrypt({
    ciphertext: Buffer.from(row.accountNumberEncrypted),
    iv: Buffer.from(row.accountNumberIv),
    keyVersion: row.encryptionKeyVersion,
  });
}

export function openSnapshotAccountNumber(snapshot: BankAccountSnapshot): string {
  return bankCipher().decrypt({
    ciphertext: Buffer.from(snapshot.account_number_encrypted, "base64"),
    iv: Buffer.from(snapshot.account_number_iv, "base64"),
    keyVersion: snapshot.encryption_key_version,
  });
}
