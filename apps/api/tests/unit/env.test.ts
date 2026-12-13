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

  test("staging and production require a Brevo key and a real sender", () => {
    for (const appEnv of ["staging", "production"]) {
      expect(() => parseEnv(source({ APP_ENV: appEnv, EMAIL_FROM_ADDRESS: "halo@preloved.id" }))).toThrow(
        /BREVO_API_KEY is required/,
      );
      expect(() => parseEnv(source({ APP_ENV: appEnv, BREVO_API_KEY: "xkeysib-test" }))).toThrow(
        /EMAIL_FROM_ADDRESS must be a real sender/,
      );
      expect(() =>
        parseEnv(
          source({
            APP_ENV: appEnv,
            BREVO_API_KEY: "xkeysib-test",
            EMAIL_FROM_ADDRESS: "no-reply@staging.example.com",
          }),
        ),
      ).toThrow(/EMAIL_FROM_ADDRESS must be a real sender/);
      const env = parseEnv(
        source({ APP_ENV: appEnv, BREVO_API_KEY: "xkeysib-test", EMAIL_FROM_ADDRESS: "halo@preloved.id" }),
      );
      expect(env.BREVO_API_KEY).toBe("xkeysib-test");
    }
    expect(parseEnv(source({ APP_ENV: "development" })).BREVO_API_KEY).toBeUndefined();
  });

  test("must be valid URLs", () => {
    expect(() => parseEnv(source({ APP_ENV: "development", BREVO_API_URL: "not a url" }))).toThrow();
  });
});

describe("login rate limit", () => {
  const productionSource = { BREVO_API_KEY: "xkeysib-test", EMAIL_FROM_ADDRESS: "halo@preloved.id" };

  test("defaults to 10 per window", () => {
    expect(parseEnv(source({ APP_ENV: "development" })).LOGIN_RATE_LIMIT_MAX).toBe(10);
  });

  test("can be raised in development and test", () => {
    expect(parseEnv(source({ APP_ENV: "test", LOGIN_RATE_LIMIT_MAX: "100" })).LOGIN_RATE_LIMIT_MAX).toBe(100);
  });

  test("cannot exceed 10 in staging and production", () => {
    for (const appEnv of ["staging", "production"]) {
      expect(() =>
        parseEnv(source({ ...productionSource, APP_ENV: appEnv, LOGIN_RATE_LIMIT_MAX: "11" })),
      ).toThrow(/LOGIN_RATE_LIMIT_MAX must not exceed 10/);
      expect(
        parseEnv(source({ ...productionSource, APP_ENV: appEnv, LOGIN_RATE_LIMIT_MAX: "5" }))
          .LOGIN_RATE_LIMIT_MAX,
      ).toBe(5);
    }
  });
});

describe("api rate limit", () => {
  const productionSource = { BREVO_API_KEY: "xkeysib-test", EMAIL_FROM_ADDRESS: "halo@preloved.id" };

  test("defaults to 300 per minute", () => {
    expect(parseEnv(source({ APP_ENV: "development" })).API_RATE_LIMIT_MAX).toBe(300);
  });

  test("can be raised in development and test", () => {
    expect(parseEnv(source({ APP_ENV: "test", API_RATE_LIMIT_MAX: "3000" })).API_RATE_LIMIT_MAX).toBe(3000);
  });

  test("cannot exceed 300 in staging and production", () => {
    for (const appEnv of ["staging", "production"]) {
      expect(() =>
        parseEnv(source({ ...productionSource, APP_ENV: appEnv, API_RATE_LIMIT_MAX: "301" })),
      ).toThrow(/API_RATE_LIMIT_MAX must not exceed 300/);
      expect(
        parseEnv(source({ ...productionSource, APP_ENV: appEnv, API_RATE_LIMIT_MAX: "120" }))
          .API_RATE_LIMIT_MAX,
      ).toBe(120);
    }
  });
});
