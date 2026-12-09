import { beforeEach, describe, expect, test } from "bun:test";
import { constantTimeEqual, FieldCipher, sealJson, unsealJson } from "../../src/lib/crypto";
import { firstForwardedIp, isIpInCidr, isTrustedProxy } from "../../src/lib/net";
import { hitRateLimit, resetRateLimits } from "../../src/lib/rate-limit";
import { sanitizeNextPath } from "../../src/modules/auth/google";
import {
  loginLockRemainingMs,
  loginRequiresCaptcha,
  recordLoginFailure,
  resetLoginThrottle,
} from "../../src/modules/auth/login-throttle";
import { assertPasswordAllowed } from "../../src/modules/auth/password-policy";

const keyOne = Buffer.alloc(32, 1).toString("base64");
const keyTwo = Buffer.alloc(32, 2).toString("base64");

beforeEach(() => {
  resetRateLimits();
  resetLoginThrottle();
});

describe("FieldCipher", () => {
  test("encrypts with the active version and decrypts older versions", () => {
    const oldCipher = new FieldCipher({ "1": keyOne }, 1);
    const encrypted = oldCipher.encrypt("1234567890");
    expect(encrypted.keyVersion).toBe(1);
    expect(encrypted.ciphertext.toString("utf8")).not.toContain("1234567890");

    const rotated = new FieldCipher({ "1": keyOne, "2": keyTwo }, 2);
    expect(rotated.decrypt(encrypted)).toBe("1234567890");
    const reencrypted = rotated.reencrypt(encrypted);
    expect(reencrypted.keyVersion).toBe(2);
    expect(rotated.decrypt(reencrypted)).toBe("1234567890");
  });

  test("rejects tampered ciphertext", () => {
    const cipher = new FieldCipher({ "1": keyOne }, 1);
    const encrypted = cipher.encrypt("rahasia");
    const tampered = Buffer.from(encrypted.ciphertext);
    tampered[0] = (tampered[0] ?? 0) ^ 0xff;
    expect(() => cipher.decrypt({ ...encrypted, ciphertext: tampered })).toThrow();
  });

  test("seals and unseals JSON with integrity", () => {
    const key = Buffer.alloc(32, 9);
    const sealed = sealJson(key, { state: "abc" });
    expect(unsealJson<{ state: string }>(key, sealed)).toEqual({ state: "abc" });
    expect(unsealJson(Buffer.alloc(32, 8), sealed)).toBeNull();
    expect(unsealJson(key, `${sealed.slice(0, -2)}xx`)).toBeNull();
  });

  test("compares strings in constant time", () => {
    expect(constantTimeEqual("abc", "abc")).toBe(true);
    expect(constantTimeEqual("abc", "abd")).toBe(false);
    expect(constantTimeEqual("abc", "abcd")).toBe(false);
  });
});

describe("network helpers", () => {
  test("matches IPv4 CIDR ranges", () => {
    expect(isIpInCidr("172.18.0.5", "172.16.0.0/12")).toBe(true);
    expect(isIpInCidr("192.168.1.1", "172.16.0.0/12")).toBe(false);
    expect(isIpInCidr("::ffff:172.18.0.5", "172.16.0.0/12")).toBe(true);
    expect(isTrustedProxy("10.0.0.1", ["172.16.0.0/12"])).toBe(false);
    expect(firstForwardedIp("203.0.113.9, 172.18.0.2")).toBe("203.0.113.9");
  });
});

describe("rate limiter", () => {
  test("blocks after the limit and reports retry time", () => {
    for (let index = 0; index < 3; index += 1) {
      expect(hitRateLimit("unit", "key", 3, 60_000).allowed).toBe(true);
    }
    const blocked = hitRateLimit("unit", "key", 3, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    expect(hitRateLimit("unit", "other", 3, 60_000).allowed).toBe(true);
  });
});

describe("login throttle", () => {
  test("requires captcha after 3 failures and locks after 5", () => {
    for (let index = 0; index < 3; index += 1) recordLoginFailure("a@example.com", "10.0.0.1");
    expect(loginRequiresCaptcha("a@example.com", "10.0.0.1")).toBe(true);
    expect(loginLockRemainingMs("a@example.com", "10.0.0.1")).toBe(0);
    for (let index = 0; index < 2; index += 1) recordLoginFailure("a@example.com", "10.0.0.1");
    expect(loginLockRemainingMs("a@example.com", "10.0.0.1")).toBeGreaterThan(0);
  });
});

describe("redirect sanitizer", () => {
  test("keeps only same-site relative paths", () => {
    expect(sanitizeNextPath("/account")).toBe("/account");
    expect(sanitizeNextPath("//evil.example")).toBe("/");
    expect(sanitizeNextPath("https://evil.example")).toBe("/");
    expect(sanitizeNextPath("/\\evil")).toBe("/");
    expect(sanitizeNextPath(undefined)).toBe("/");
  });
});

describe("password policy", () => {
  test("rejects common passwords and passwords equal to email or username", () => {
    expect(() => assertPasswordAllowed("password1", {})).toThrow();
    expect(() => assertPasswordAllowed("rani.lestari", { email: "rani.lestari@example.com" })).toThrow();
    expect(() => assertPasswordAllowed("tokorani", { username: "tokorani" })).toThrow();
    expect(() => assertPasswordAllowed("Benar-Benar-Aman-1", { email: "rani@example.com" })).not.toThrow();
  });
});
