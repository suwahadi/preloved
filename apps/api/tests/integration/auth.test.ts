import { afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { advanceClockForTesting, setClockForTesting } from "../../src/lib/time/clock";
import { setGoogleProvider } from "../../src/modules/auth/google";
import {
  type DataBody,
  type ErrorBody,
  extractTokenFromEmail,
  registerUser,
  TestClient,
  uniqueEmail,
} from "../helpers/client";
import { getHarness, type Harness } from "../helpers/harness";

let harness: Harness;

beforeAll(async () => {
  harness = await getHarness();
});

beforeEach(async () => {
  await harness.reset();
});

afterEach(() => {
  setClockForTesting(undefined);
});

type Me = {
  user: { id: string; email: string };
  flags: { email_verified: boolean; consent_pending: boolean };
};

describe("registration and verification", () => {
  test("registers, sends verification email, and verifies", async () => {
    const client = new TestClient(harness);
    const email = uniqueEmail();
    const response = await client.post<DataBody<Me>>("/api/v1/auth/register", {
      email,
      password: "Benar-Benar-Aman-1",
      name: "Rani",
      accept_terms: true,
      age_confirmed: true,
      turnstile_token: "turnstile-ok",
    });
    expect(response.status).toBe(201);
    expect(response.body.data.flags.email_verified).toBe(false);
    expect(response.body.data.flags.consent_pending).toBe(false);
    expect(client.cookies.has("sid")).toBe(true);

    const emails = await harness.deliverEmails();
    expect(emails).toHaveLength(1);
    const token = extractTokenFromEmail(emails[0]?.text ?? "", "/verify-email");
    const verify = await client.post<DataBody<{ ok: true; next: string | null }>>(
      "/api/v1/auth/verify-email",
      { token },
    );
    expect(verify.status).toBe(200);
    expect(verify.body.data.next).toBeNull();

    const me = await client.get<DataBody<Me>>("/api/v1/auth/me");
    expect(me.body.data.flags.email_verified).toBe(true);

    const reuse = await client.post<ErrorBody>("/api/v1/auth/verify-email", { token });
    expect(reuse.status).toBe(400);
    expect(reuse.body.error.code).toBe("TOKEN_INVALID");
  });

  test("keeps a safe next path with the verification token", async () => {
    const client = new TestClient(harness);
    const email = uniqueEmail("next");
    const register = await client.post("/api/v1/auth/register", {
      email,
      password: "Benar-Benar-Aman-1",
      name: "Rani",
      accept_terms: true,
      age_confirmed: true,
      turnstile_token: "turnstile-ok",
      next: "/checkout?product=abc",
    });
    expect(register.status).toBe(201);

    const resendUnsafe = await client.post("/api/v1/auth/resend-verification", {
      next: "https://evil.example",
    });
    expect(resendUnsafe.status).toBe(200);
    const resendPlain = await client.post("/api/v1/auth/resend-verification");
    expect(resendPlain.status).toBe(200);
    const resendSafe = await client.post("/api/v1/auth/resend-verification", {
      next: "/products/kemeja-linen",
    });
    expect(resendSafe.status).toBe(200);

    const emails = await harness.deliverEmails();
    const tokens = emails
      .filter((message) => message.to === email)
      .map((message) => extractTokenFromEmail(message.text, "/verify-email"));
    expect(tokens).toHaveLength(4);

    const stale = await client.post<ErrorBody>("/api/v1/auth/verify-email", { token: tokens[0] });
    expect(stale.body.error.code).toBe("TOKEN_INVALID");

    const verify = await client.post<DataBody<{ ok: true; next: string | null }>>(
      "/api/v1/auth/verify-email",
      { token: tokens[3] },
    );
    expect(verify.status).toBe(200);
    expect(verify.body.data.next).toBe("/products/kemeja-linen");
  });

  test("drops an unsafe next path from the verification token", async () => {
    const client = new TestClient(harness);
    const email = uniqueEmail("unsafe");
    await client.post("/api/v1/auth/register", {
      email,
      password: "Benar-Benar-Aman-1",
      name: "Rani",
      accept_terms: true,
      age_confirmed: true,
      turnstile_token: "turnstile-ok",
      next: "//evil.example/path",
    });
    const emails = await harness.deliverEmails();
    const message = emails.find((item) => item.to === email);
    const token = extractTokenFromEmail(message?.text ?? "", "/verify-email");
    const verify = await client.post<DataBody<{ ok: true; next: string | null }>>(
      "/api/v1/auth/verify-email",
      { token },
    );
    expect(verify.body.data.next).toBeNull();
  });

  test("rejects missing consent, captcha, weak password, and duplicates", async () => {
    const client = new TestClient(harness);
    const email = uniqueEmail();
    const base = {
      email,
      password: "Benar-Benar-Aman-1",
      name: "Rani",
      accept_terms: true,
      age_confirmed: true,
    };

    const noCaptcha = await client.post<ErrorBody>("/api/v1/auth/register", base);
    expect(noCaptcha.body.error.code).toBe("CAPTCHA_REQUIRED");

    const noConsent = await client.post<ErrorBody>("/api/v1/auth/register", {
      ...base,
      age_confirmed: false,
      turnstile_token: "turnstile-ok",
    });
    expect(noConsent.status).toBe(422);
    expect(noConsent.body.error.code).toBe("CONSENT_REQUIRED");

    const weak = await client.post<ErrorBody>("/api/v1/auth/register", {
      ...base,
      password: "password1",
      turnstile_token: "turnstile-ok",
    });
    expect(weak.body.error.code).toBe("PASSWORD_TOO_WEAK");

    const ok = await client.post("/api/v1/auth/register", { ...base, turnstile_token: "turnstile-ok" });
    expect(ok.status).toBe(201);
    const duplicate = await new TestClient(harness, "10.9.9.9").post<ErrorBody>("/api/v1/auth/register", {
      ...base,
      email: email.toUpperCase(),
      turnstile_token: "turnstile-ok",
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("EMAIL_ALREADY_REGISTERED");
  });

  test("returns Indonesian validation messages", async () => {
    const client = new TestClient(harness);
    const response = await client.post<ErrorBody>("/api/v1/auth/register", { email: "bad", password: "x" });
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(response.body.error.message).toBe("Data yang dikirim tidak valid.");
    const fields = response.body.error.details?.map((detail) => detail.field) ?? [];
    expect(fields).toContain("email");
    expect(fields).toContain("password");
  });
});

describe("login, throttling, and logout", () => {
  test("logs in and out", async () => {
    const { email, password } = await registerUser(harness);
    const client = new TestClient(harness, "10.2.0.1");
    const login = await client.post<DataBody<Me>>("/api/v1/auth/login", { email, password });
    expect(login.status).toBe(200);
    expect(login.body.data.user.email).toBe(email);
    const logout = await client.post("/api/v1/auth/logout");
    expect(logout.status).toBe(200);
    const me = await client.get<ErrorBody>("/api/v1/auth/me");
    expect(me.status).toBe(401);
  });

  test("applies progressive delay and captcha after failures", async () => {
    setClockForTesting(new Date("2026-12-09T03:00:00Z"));
    const { email } = await registerUser(harness);
    const client = new TestClient(harness, "10.3.0.1");
    for (let attempt = 1; attempt <= 3; attempt++) {
      const response = await client.post<ErrorBody>("/api/v1/auth/login", {
        email,
        password: "wrong-password-1",
      });
      expect(response.body.error.code).toBe("INVALID_CREDENTIALS");
    }
    const needsCaptcha = await client.post<ErrorBody>("/api/v1/auth/login", {
      email,
      password: "wrong-password-1",
    });
    expect(needsCaptcha.body.error.code).toBe("CAPTCHA_REQUIRED");
    for (let attempt = 4; attempt <= 5; attempt++) {
      const response = await client.post<ErrorBody>("/api/v1/auth/login", {
        email,
        password: "wrong-password-1",
        turnstile_token: "turnstile-ok",
      });
      expect(response.body.error.code).toBe("INVALID_CREDENTIALS");
    }
    const locked = await client.post<ErrorBody>("/api/v1/auth/login", {
      email,
      password: "wrong-password-1",
      turnstile_token: "turnstile-ok",
    });
    expect(locked.status).toBe(429);
    expect(locked.body.error.code).toBe("LOGIN_TEMPORARILY_LOCKED");
    expect(Number(locked.headers.get("retry-after"))).toBeGreaterThan(0);
    advanceClockForTesting(31_000);
    const afterLock = await client.post<ErrorBody>("/api/v1/auth/login", {
      email,
      password: "wrong-password-1",
      turnstile_token: "turnstile-ok",
    });
    expect(afterLock.body.error.code).toBe("INVALID_CREDENTIALS");
    const lockedLonger = await client.post<ErrorBody>("/api/v1/auth/login", {
      email,
      password: "wrong-password-1",
      turnstile_token: "turnstile-ok",
    });
    expect(lockedLonger.status).toBe(429);
    expect(Number(lockedLonger.headers.get("retry-after"))).toBeGreaterThan(31);
  });

  test("suspended users cannot log in and lose sessions", async () => {
    const { client, email, password, userId } = await registerUser(harness);
    await harness.sql`update users set status = 'suspended' where id = ${userId}`;
    const me = await client.get("/api/v1/auth/me");
    expect(me.status).toBe(401);
    const login = await new TestClient(harness).post<ErrorBody>("/api/v1/auth/login", { email, password });
    expect(login.body.error.code).toBe("ACCOUNT_SUSPENDED");
  });

  test("sends new device email for a second device", async () => {
    const { email, password, userId } = await registerUser(harness);
    await harness.deliverEmails();
    harness.emails.length = 0;
    const other = new TestClient(harness, "10.4.0.1");
    await other.post("/api/v1/auth/login", { email, password });
    const emails = await harness.deliverEmails();
    expect(emails.some((message) => message.subject.includes("perangkat baru"))).toBe(true);
    const notices = await harness.sql<Array<{ title: string }>>`
      select title from notifications where user_id = ${userId} and type = 'security'
    `;
    expect(notices.map((notice) => notice.title)).toEqual(["Login dari perangkat baru"]);
  });
});

describe("password reset", () => {
  test("forgot password responds the same and resets with session revocation", async () => {
    const { client, email } = await registerUser(harness);
    const anonymous = new TestClient(harness, "10.5.0.1");
    const unknown = await anonymous.post("/api/v1/auth/forgot-password", {
      email: "nobody@example.com",
      turnstile_token: "turnstile-ok",
    });
    const known = await anonymous.post("/api/v1/auth/forgot-password", {
      email,
      turnstile_token: "turnstile-ok",
    });
    expect(unknown.status).toBe(200);
    expect(known.status).toBe(200);
    expect(JSON.stringify(unknown.body)).toBe(JSON.stringify(known.body));

    harness.emails.length = 0;
    const emails = await harness.deliverEmails();
    const resetEmail = emails.find((message) => message.subject.includes("Atur ulang"));
    const token = extractTokenFromEmail(resetEmail?.text ?? "", "/reset-password");
    const reset = await anonymous.post("/api/v1/auth/reset-password", {
      token,
      password: "Password-Baru-Kuat-9",
    });
    expect(reset.status).toBe(200);

    const oldSession = await client.get("/api/v1/auth/me");
    expect(oldSession.status).toBe(401);
    const login = await new TestClient(harness).post("/api/v1/auth/login", {
      email,
      password: "Password-Baru-Kuat-9",
    });
    expect(login.status).toBe(200);
  });
});

describe("CSRF and CORS", () => {
  test("rejects unsafe requests without CSRF token or with bad origin", async () => {
    const client = new TestClient(harness);
    const noToken = await client.post<ErrorBody>(
      "/api/v1/auth/login",
      { email: "a@b.c", password: "x" },
      { withCsrf: false },
    );
    expect(noToken.status).toBe(403);
    expect(noToken.body.error.code).toBe("CSRF_INVALID");
    const badOrigin = await client.post<ErrorBody>(
      "/api/v1/auth/login",
      { email: "a@b.c", password: "x" },
      { origin: "https://evil.example" },
    );
    expect(badOrigin.status).toBe(403);
    expect(badOrigin.body.error.code).toBe("ORIGIN_NOT_ALLOWED");
  });

  test("CORS allows configured origin with credentials only", async () => {
    const allowed = await harness.app.request("/api/v1/health", {
      headers: { origin: "http://localhost:3000" },
    });
    expect(allowed.headers.get("access-control-allow-origin")).toBe("http://localhost:3000");
    expect(allowed.headers.get("access-control-allow-credentials")).toBe("true");
    const denied = await harness.app.request("/api/v1/health", {
      headers: { origin: "https://evil.example" },
    });
    expect(denied.headers.get("access-control-allow-origin")).toBeNull();
  });
});

describe("Google OAuth", () => {
  async function runGoogleFlow(
    client: TestClient,
    profile: { sub: string; email: string; emailVerified: boolean; name: string },
  ) {
    setGoogleProvider({ exchangeCode: async () => profile });
    const start = await client.get("/api/v1/auth/google/start?next=/account");
    expect(start.status).toBe(302);
    const location = new URL(start.headers.get("location") ?? "");
    expect(location.hostname).toBe("accounts.google.com");
    expect(location.searchParams.get("code_challenge_method")).toBe("S256");
    const state = location.searchParams.get("state") ?? "";
    return client.get(`/api/v1/auth/google/callback?code=abc&state=${encodeURIComponent(state)}`);
  }

  test("creates a new verified account with pending consent", async () => {
    const client = new TestClient(harness);
    const email = uniqueEmail("google");
    const callback = await runGoogleFlow(client, { sub: "g-1", email, emailVerified: true, name: "Gugel" });
    const redirect = new URL(callback.headers.get("location") ?? "");
    expect(redirect.pathname).toBe("/auth/google/complete");
    expect(redirect.searchParams.get("next")).toBe("/account");
    const me = await client.get<DataBody<Me>>("/api/v1/auth/me");
    expect(me.body.data.flags.email_verified).toBe(true);
    expect(me.body.data.flags.consent_pending).toBe(true);
  });

  test("links to an existing account when Google email is verified", async () => {
    const { email, userId } = await registerUser(harness, { verify: false });
    const client = new TestClient(harness, "10.6.0.1");
    await runGoogleFlow(client, { sub: "g-2", email, emailVerified: true, name: "X" });
    const me = await client.get<DataBody<Me>>("/api/v1/auth/me");
    expect(me.body.data.user.id).toBe(userId);
    const [link] = await harness.sql<
      { count: number }[]
    >`select count(*)::int as count from oauth_accounts where user_id = ${userId}`;
    expect(link?.count).toBe(1);
  });

  test("rejects unverified Google email and bad state", async () => {
    const client = new TestClient(harness);
    const callback = await runGoogleFlow(client, {
      sub: "g-3",
      email: uniqueEmail(),
      emailVerified: false,
      name: "X",
    });
    expect(new URL(callback.headers.get("location") ?? "").searchParams.get("error")).toBe(
      "OAUTH_EMAIL_NOT_VERIFIED",
    );
    const badState = await client.get("/api/v1/auth/google/callback?code=abc&state=forged");
    expect(new URL(badState.headers.get("location") ?? "").searchParams.get("error")).toBe("OAUTH_FAILED");
  });
});

describe("health and request id", () => {
  test("health responds with request id and security headers", async () => {
    const response = await harness.app.request("/api/v1/health", {
      headers: { "x-request-id": "0193b8c2-0000-7000-8000-000000000001" },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("x-request-id")).toBe("0193b8c2-0000-7000-8000-000000000001");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    const ready = await harness.app.request("/api/v1/ready");
    expect(ready.status).toBe(200);
  });

  test("unknown route returns 404 error envelope", async () => {
    const response = await harness.app.request("/api/v1/does-not-exist");
    expect(response.status).toBe(404);
    const body = (await response.json()) as ErrorBody;
    expect(body.error.code).toBe("NOT_FOUND");
  });
});
