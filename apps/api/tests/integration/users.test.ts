import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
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

async function securityTitles(userId: string): Promise<string[]> {
  const rows = await harness.sql<Array<{ title: string }>>`
    select title from notifications where user_id = ${userId} and type = 'security' order by created_at
  `;
  return rows.map((row) => row.title);
}

type Profile = {
  id: string;
  email: string;
  name: string;
  username: string | null;
  phone: string | null;
  bio: string | null;
  notification_preferences: { email_offers: boolean; email_chat: boolean };
};

type Me = {
  user: { id: string };
  flags: { consent_pending: boolean; pending_documents: Array<{ type: string }> };
};

describe("profile", () => {
  test("reads and updates profile with normalized phone and unique username", async () => {
    const { client } = await registerUser(harness);
    const initial = await client.get<DataBody<Profile>>("/api/v1/users/me");
    expect(initial.status).toBe(200);
    expect(initial.headers.get("cache-control")).toContain("no-store");
    expect(initial.body.data.notification_preferences).toEqual({ email_offers: true, email_chat: true });

    const updated = await client.patch<DataBody<Profile>>("/api/v1/users/me", {
      name: "Rani Lestari",
      username: "Rani_Store",
      phone: "0812-3456-7890",
      bio: "Jual baju bekas berkualitas.",
    });
    expect(updated.status).toBe(200);
    expect(updated.body.data.username).toBe("rani_store");
    expect(updated.body.data.phone).toBe("+6281234567890");
    expect(updated.body.data.bio).toBe("Jual baju bekas berkualitas.");

    const other = await registerUser(harness);
    const taken = await other.client.patch<ErrorBody>("/api/v1/users/me", { username: "rani_store" });
    expect(taken.status).toBe(409);
    expect(taken.body.error.code).toBe("USERNAME_TAKEN");

    const invalid = await other.client.patch<ErrorBody>("/api/v1/users/me", { username: "A!", phone: "123" });
    expect(invalid.status).toBe(422);
    const fields = invalid.body.error.details?.map((detail) => detail.field).sort();
    expect(fields).toEqual(["phone", "username"]);
  });

  test("requires login", async () => {
    const response = await new TestClient(harness).get<ErrorBody>("/api/v1/users/me");
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  test("updates notification preferences", async () => {
    const { client } = await registerUser(harness);
    const response = await client.patch<DataBody<Profile>>("/api/v1/users/me/notification-preferences", {
      email_chat: false,
    });
    expect(response.body.data.notification_preferences).toEqual({ email_offers: true, email_chat: false });
  });
});

describe("password change", () => {
  test("requires current password and revokes other sessions", async () => {
    const { client, email, password, userId } = await registerUser(harness);
    const second = new TestClient(harness, "10.5.5.5");
    expect((await second.post("/api/v1/auth/login", { email, password })).status).toBe(200);

    const wrong = await client.patch<ErrorBody>("/api/v1/users/me/password", {
      current_password: "salah-sekali-123",
      new_password: "Password-Baru-Kuat-9",
    });
    expect(wrong.status).toBe(422);
    expect(wrong.body.error.code).toBe("PASSWORD_INCORRECT");

    const weak = await client.patch<ErrorBody>("/api/v1/users/me/password", {
      current_password: password,
      new_password: "password1",
    });
    expect(weak.body.error.code).toBe("PASSWORD_TOO_WEAK");

    harness.emails.length = 0;
    const oldSessionToken = client.cookies.get("sid");
    const ok = await client.patch("/api/v1/users/me/password", {
      current_password: password,
      new_password: "Password-Baru-Kuat-9",
    });
    expect(ok.status).toBe(200);
    expect(client.cookies.get("sid")).toBeDefined();
    expect(client.cookies.get("sid")).not.toBe(oldSessionToken);
    expect((await client.get("/api/v1/users/me")).status).toBe(200);
    const stale = new TestClient(harness, "10.7.7.7");
    stale.cookies.set("sid", oldSessionToken as string);
    expect((await stale.get("/api/v1/users/me")).status).toBe(401);
    expect((await second.get("/api/v1/users/me")).status).toBe(401);
    const emails = await harness.deliverEmails();
    expect(emails.some((message) => message.to === email && message.subject.includes("Password"))).toBe(true);
    expect(await securityTitles(userId)).toContain("Password diganti");

    const relogin = await new TestClient(harness, "10.6.6.6").post("/api/v1/auth/login", {
      email,
      password: "Password-Baru-Kuat-9",
    });
    expect(relogin.status).toBe(200);
  });
});

describe("email change", () => {
  test("confirms new email, notifies old email, and cancel restores it", async () => {
    const { client, email, password, userId } = await registerUser(harness);
    const newEmail = uniqueEmail("baru");

    const noPassword = await client.post<ErrorBody>("/api/v1/users/me/email-change", { new_email: newEmail });
    expect(noPassword.body.error.code).toBe("PASSWORD_INCORRECT");

    harness.emails.length = 0;
    const requested = await client.post("/api/v1/users/me/email-change", { new_email: newEmail, password });
    expect(requested.status).toBe(200);
    const [confirmMail] = (await harness.deliverEmails()).filter((message) => message.to === newEmail);
    expect(confirmMail).toBeDefined();
    const confirmToken = extractTokenFromEmail(confirmMail?.text ?? "", "/email-change/confirm");

    harness.emails.length = 0;
    const confirmed = await new TestClient(harness).post("/api/v1/users/me/email-change/confirm", {
      token: confirmToken,
    });
    expect(confirmed.status).toBe(200);
    const profile = await client.get<DataBody<Profile>>("/api/v1/users/me");
    expect(profile.body.data.email).toBe(newEmail);

    const reused = await new TestClient(harness).post<ErrorBody>("/api/v1/users/me/email-change/confirm", {
      token: confirmToken,
    });
    expect(reused.body.error.code).toBe("TOKEN_INVALID");

    const [oldMail] = (await harness.deliverEmails()).filter((message) => message.to === email);
    expect(oldMail?.text).toContain(newEmail);
    const cancelToken = extractTokenFromEmail(oldMail?.text ?? "", "/email-change/cancel");

    const cancelled = await new TestClient(harness).post("/api/v1/users/me/email-change/cancel", {
      token: cancelToken,
    });
    expect(cancelled.status).toBe(200);
    expect((await client.get("/api/v1/users/me")).status).toBe(401);
    const login = await new TestClient(harness).post<DataBody<Me>>("/api/v1/auth/login", { email, password });
    expect(login.status).toBe(200);
    const titles = await securityTitles(userId);
    expect(titles).toContain("Email akun diganti");
    expect(titles).toContain("Perubahan email dibatalkan");
  });

  test("rejects an email that is already registered", async () => {
    const first = await registerUser(harness);
    const second = await registerUser(harness);
    const response = await second.client.post<ErrorBody>("/api/v1/users/me/email-change", {
      new_email: first.email,
      password: second.password,
    });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("EMAIL_ALREADY_REGISTERED");
  });
});

describe("sessions", () => {
  test("lists sessions and revokes one or all others", async () => {
    const { client, email, password } = await registerUser(harness);
    const second = new TestClient(harness, "10.7.7.7");
    const third = new TestClient(harness, "10.8.8.8");
    await second.post("/api/v1/auth/login", { email, password });
    await third.post("/api/v1/auth/login", { email, password });

    const list =
      await client.get<DataBody<Array<{ id: string; current: boolean; ip_address: string }>>>(
        "/api/v1/users/me/sessions",
      );
    expect(list.body.data).toHaveLength(3);
    const current = list.body.data.find((session) => session.current);
    expect(current).toBeDefined();
    const secondSession = list.body.data.find((session) => session.ip_address === "10.7.7.7");

    const self = await client.delete<ErrorBody>(`/api/v1/users/me/sessions/${current?.id}`);
    expect(self.status).toBe(422);

    expect((await client.delete(`/api/v1/users/me/sessions/${secondSession?.id}`)).status).toBe(200);
    expect((await second.get("/api/v1/users/me")).status).toBe(401);
    expect((await third.get("/api/v1/users/me")).status).toBe(200);

    const all = await client.delete<DataBody<{ revoked: number }>>("/api/v1/users/me/sessions");
    expect(all.body.data.revoked).toBe(1);
    expect((await third.get("/api/v1/users/me")).status).toBe(401);
    expect((await client.get("/api/v1/users/me")).status).toBe(200);

    const stranger = await registerUser(harness);
    const foreign = await stranger.client.delete<ErrorBody>(`/api/v1/users/me/sessions/${current?.id}`);
    expect(foreign.status).toBe(404);
  });
});

describe("consents", () => {
  test("new legal version requires re-consent", async () => {
    const { client, userId } = await registerUser(harness);
    const before = await client.get<DataBody<Me>>("/api/v1/auth/me");
    expect(before.body.data.flags.consent_pending).toBe(false);

    await harness.sql`
      insert into legal_documents (id, type, version, content_md)
      values (gen_random_uuid(), 'terms', 2, '# Syarat baru untuk pengujian')
    `;
    const after = await client.get<DataBody<Me>>("/api/v1/auth/me");
    expect(after.body.data.flags.consent_pending).toBe(true);
    expect(after.body.data.flags.pending_documents.map((document) => document.type)).toEqual(["terms"]);

    const missing = await client.post<ErrorBody>("/api/v1/users/me/consents", {});
    expect(missing.status).toBe(422);

    const accepted = await client.post<DataBody<Me>>("/api/v1/users/me/consents", { accept_terms: true });
    expect(accepted.status).toBe(200);
    expect(accepted.body.data.flags.consent_pending).toBe(false);
    const rows =
      await harness.sql`select count(*)::int as count from user_consents where user_id = ${userId}`;
    expect(rows[0]?.count).toBe(3);
  });
});
