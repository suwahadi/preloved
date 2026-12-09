import { describe, expect, test } from "bun:test";
import { parseEnv } from "../../src/config/env";

const key = Buffer.alloc(32, 9).toString("base64");

function source(overrides: Record<string, string>): Record<string, string> {
  return {
    APP_URL: "http://localhost:3000",
    API_URL: "http://localhost:3001",
    DATABASE_URL: "postgresql://app_user:app_password@localhost:5432/marketplace",
    OAUTH_STATE_SECRET: key,
    BANK_ENCRYPTION_KEYS: JSON.stringify({ "1": key }),
    BANK_HMAC_KEY: key,
    ...overrides,
  };
}

describe("provider URL overrides", () => {
  test("default to the real provider when unset", () => {
    const env = parseEnv(source({ APP_ENV: "development" }));
    expect(env.MIDTRANS_SNAP_URL).toBeUndefined();
    expect(env.MIDTRANS_API_URL).toBeUndefined();
    expect(env.BREVO_API_URL).toBeUndefined();
  });

  test("are accepted in development", () => {
    const env = parseEnv(
      source({
        APP_ENV: "development",
        MIDTRANS_SNAP_URL: "http://localhost:8434",
        MIDTRANS_API_URL: "http://localhost:8434",
        BREVO_API_URL: "http://localhost:8434",
      }),
    );
    expect(env.MIDTRANS_API_URL).toBe("http://localhost:8434");
  });

  test("are rejected in staging and production", () => {
    for (const appEnv of ["staging", "production"]) {
      expect(() => parseEnv(source({ APP_ENV: appEnv, MIDTRANS_API_URL: "http://localhost:8434" }))).toThrow(
        /only allowed in development and test/,
      );
      expect(() => parseEnv(source({ APP_ENV: appEnv, BREVO_API_URL: "http://localhost:8434" }))).toThrow(
        /only allowed in development and test/,
      );
    }
  });

  test("must be valid URLs", () => {
    expect(() => parseEnv(source({ APP_ENV: "development", BREVO_API_URL: "not a url" }))).toThrow();
  });
});
