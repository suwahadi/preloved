import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@preloved/shared";
import { AppError, fieldError } from "../../lib/errors";

let commonPasswords: Set<string> | undefined;

function loadCommonPasswords(): Set<string> {
  if (!commonPasswords) {
    const raw = readFileSync(join(import.meta.dir, "data/common-passwords.txt"), "utf8");
    commonPasswords = new Set(
      raw
        .split("\n")
        .map((line) => line.trim().toLowerCase())
        .filter((line) => line.length > 0),
    );
  }
  return commonPasswords;
}

export function isCommonPassword(password: string): boolean {
  return loadCommonPasswords().has(password.toLowerCase());
}

export function assertPasswordAllowed(
  password: string,
  context: { email?: string | null; username?: string | null },
  field = "password",
): void {
  if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
    throw fieldError(field, `Password harus ${PASSWORD_MIN_LENGTH}–${PASSWORD_MAX_LENGTH} karakter.`);
  }
  const lowered = password.toLowerCase();
  const emailLocal = context.email?.toLowerCase().split("@")[0];
  if (
    isCommonPassword(password) ||
    lowered === context.email?.toLowerCase() ||
    (emailLocal && lowered === emailLocal) ||
    (context.username && lowered === context.username.toLowerCase())
  ) {
    throw new AppError("PASSWORD_TOO_WEAK", 422, {
      details: [{ field, message: "Password terlalu mudah ditebak atau sama dengan email/username." }],
    });
  }
}

export const ARGON2_OPTIONS = { algorithm: "argon2id", memoryCost: 19_456, timeCost: 2 } as const;

export async function hashPassword(password: string): Promise<string> {
  return Bun.password.hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  try {
    return await Bun.password.verify(password, hash);
  } catch {
    return false;
  }
}

const dummyHashPromise = hashPassword("dummy-password-for-timing");

export async function burnPasswordVerification(password: string): Promise<void> {
  await verifyPassword(password, await dummyHashPromise);
}
