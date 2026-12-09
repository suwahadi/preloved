import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { promoteToAdmin } from "../../src/cli/admin-create";
import { getSettings } from "../../src/modules/settings/service";
import { type DataBody, type ErrorBody, makeAdmin, registerUser, TestClient } from "../helpers/client";
import { getHarness, type Harness } from "../helpers/harness";

let harness: Harness;

beforeAll(async () => {
  harness = await getHarness();
});

beforeEach(async () => {
  await harness.reset();
});

type AuditLog = {
  action: string;
  target_type: string;
  before: unknown;
  after: unknown;
  reason: string | null;
};

async function adminClient(): Promise<{ client: TestClient; userId: string }> {
  const { client, userId } = await registerUser(harness);
  await makeAdmin(harness, userId);
  return { client, userId };
}

describe("admin guard", () => {
  test("rejects anonymous and non-admin users", async () => {
    expect((await new TestClient(harness).get("/api/v1/admin/settings")).status).toBe(401);
    const { client } = await registerUser(harness);
    const response = await client.get<ErrorBody>("/api/v1/admin/settings");
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });
});

describe("admin settings", () => {
  test("updates settings, refreshes cache, and writes audit log", async () => {
    const { client } = await adminClient();
    const current = await client.get<DataBody<{ platform_fee_percent: number }>>("/api/v1/admin/settings");
    expect(current.body.data.platform_fee_percent).toBe(5);

    const updated = await client.patch<
      DataBody<{ platform_fee_percent: number; ship_deadline_days: number }>
    >("/api/v1/admin/settings", {
      values: { platform_fee_percent: 7.5, ship_deadline_days: 4 },
      reason: "Penyesuaian fee",
    });
    expect(updated.status).toBe(200);
    expect(updated.body.data.platform_fee_percent).toBe(7.5);
    expect((await getSettings()).ship_deadline_days).toBe(4);

    const logs = await client.get<DataBody<AuditLog[]>>("/api/v1/admin/audit-logs?action=settings.update");
    expect(logs.body.data).toHaveLength(1);
    expect(logs.body.data[0]?.before).toEqual({ platform_fee_percent: 5, ship_deadline_days: 3 });
    expect(logs.body.data[0]?.after).toEqual({ platform_fee_percent: 7.5, ship_deadline_days: 4 });
    expect(logs.body.data[0]?.reason).toBe("Penyesuaian fee");
  });

  test("rejects out-of-range and unknown keys", async () => {
    const { client } = await adminClient();
    const outOfRange = await client.patch<ErrorBody>("/api/v1/admin/settings", {
      values: { payment_expiry_minutes: 5 },
    });
    expect(outOfRange.status).toBe(422);
    const unknown = await client.patch<ErrorBody>("/api/v1/admin/settings", {
      values: { secret_flag: true },
    });
    expect(unknown.status).toBe(422);
    const rows = await harness.sql`select count(*)::int as count from admin_audit_logs`;
    expect(rows[0]?.count).toBe(0);
  });
});

describe("admin legal documents", () => {
  test("publishes a new version and asks users to consent again", async () => {
    const { client } = await adminClient();
    const user = await registerUser(harness);
    const published = await client.post<DataBody<{ version: number }>>("/api/v1/admin/legal-documents", {
      type: "privacy",
      content_md: "# Kebijakan Privasi v2\n\nIsi kebijakan baru.",
    });
    expect(published.status).toBe(201);
    expect(published.body.data.version).toBe(2);

    const publicDoc = await new TestClient(harness).get<DataBody<{ version: number }>>(
      "/api/v1/legal/privacy",
    );
    expect(publicDoc.body.data.version).toBe(2);

    const me = await user.client.get<DataBody<{ flags: { consent_pending: boolean } }>>("/api/v1/auth/me");
    expect(me.body.data.flags.consent_pending).toBe(true);

    const versions = await client.get<DataBody<unknown[]>>("/api/v1/admin/legal-documents?type=privacy");
    expect(versions.body.data).toHaveLength(2);
    const logs = await client.get<DataBody<AuditLog[]>>(
      "/api/v1/admin/audit-logs?target_type=legal_document",
    );
    expect(logs.body.data[0]?.action).toBe("legal.publish");
  });
});

describe("admin system and CLI", () => {
  test("returns system metrics", async () => {
    const { client } = await adminClient();
    const response =
      await client.get<DataBody<{ checks: { database: boolean }; request_count: number }>>(
        "/api/v1/admin/system",
      );
    expect(response.status).toBe(200);
    expect(response.body.data.checks.database).toBe(true);
  });

  test("admin:create promotes a registered user", async () => {
    const { client, email } = await registerUser(harness);
    expect(await promoteToAdmin("missing@example.com")).toBe("not_found");
    expect(await promoteToAdmin(email.toUpperCase())).toBe("promoted");
    expect(await promoteToAdmin(email)).toBe("already_admin");
    expect((await client.get("/api/v1/admin/settings")).status).toBe(200);
    const rows = await harness.sql`select action from admin_audit_logs`;
    expect(rows.map((row) => row.action)).toEqual(["user.promote_admin"]);
  });
});
