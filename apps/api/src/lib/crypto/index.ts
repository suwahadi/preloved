import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function sha256Hex(input: string | Buffer): string {
  return createHash("sha256").update(input).digest("hex");
}

export function sha512Hex(input: string): string {
  return createHash("sha512").update(input).digest("hex");
}

export function hmacSha256Hex(key: Buffer, input: string): string {
  return createHmac("sha256", key).update(input).digest("hex");
}

export function constantTimeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) {
    timingSafeEqual(leftBuffer, leftBuffer);
    return false;
  }
  return timingSafeEqual(leftBuffer, rightBuffer);
}

export type EncryptedValue = { ciphertext: Buffer; iv: Buffer; keyVersion: number };

export class FieldCipher {
  readonly #keys: Map<number, Buffer>;
  readonly #activeVersion: number;

  constructor(keys: Record<string, string>, activeVersion: number) {
    this.#keys = new Map(
      Object.entries(keys).map(([version, key]) => [Number(version), Buffer.from(key, "base64")]),
    );
    for (const key of this.#keys.values()) {
      if (key.length !== 32) throw new Error("Encryption keys must be 32 bytes");
    }
    if (!this.#keys.has(activeVersion)) throw new Error("Active encryption key version is missing");
    this.#activeVersion = activeVersion;
  }

  get activeVersion(): number {
    return this.#activeVersion;
  }

  encrypt(plaintext: string): EncryptedValue {
    const key = this.#keys.get(this.#activeVersion) as Buffer;
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return { ciphertext: Buffer.concat([encrypted, tag]), iv, keyVersion: this.#activeVersion };
  }

  decrypt(value: EncryptedValue): string {
    const key = this.#keys.get(value.keyVersion);
    if (!key) throw new Error(`Unknown encryption key version ${value.keyVersion}`);
    const tag = value.ciphertext.subarray(value.ciphertext.length - 16);
    const body = value.ciphertext.subarray(0, value.ciphertext.length - 16);
    const decipher = createDecipheriv("aes-256-gcm", key, value.iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
  }

  reencrypt(value: EncryptedValue): EncryptedValue {
    if (value.keyVersion === this.#activeVersion) return value;
    return this.encrypt(this.decrypt(value));
  }
}

export function sealJson(key: Buffer, payload: unknown): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}

export function unsealJson<T>(key: Buffer, sealed: string): T | null {
  try {
    const raw = Buffer.from(sealed, "base64url");
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const body = raw.subarray(28);
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return JSON.parse(Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8")) as T;
  } catch {
    return null;
  }
}
