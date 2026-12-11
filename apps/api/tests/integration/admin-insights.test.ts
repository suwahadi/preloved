import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { eventHub } from "../../src/lib/events/hub";
import { setPaymentGateway } from "../../src/lib/payments/midtrans";
import { makeSeller, masterIds, publishedListing } from "../helpers/catalog";
import {
  type TestClient as Client,
  type DataBody,
  type ErrorBody,
  makeAdmin,
  registerUser,
  TestClient,
} from "../helpers/client";
import { getHarness, type Harness } from "../helpers/harness";
import { completedOrder, paidOrder } from "../helpers/orders";
import { FakePaymentGateway } from "../helpers/payments";

let harness: Harness;
let gateway: FakePaymentGateway;

type AdminUser = {
  id: string;
  status: string;
  suspended_reason: string | null;
  stats: { active_listings: number; completed_sales: number };
  wallet: { available: number };
  recent_orders: Array<{ order_number: string; role: string }>;
};
type Paged<T> = { data: T[]; meta: { total: number } };
type AdminOrder = {
  order_number: string;
  shipping_address: { full_address: string } | null;
  platform_fee_amount: number | null;
  buyer: { email: string };
  ledger: Array<{ entry_type: string; amount: number }>;
};
type Category = { id: string; slug: string; name: string; parent_id: string | null; product_count: number };
type Dashboard = {
  transactions: { gmv: number; paid_orders: number; fee_revenue: number; daily: Array<{ gmv: number }> };
  money_held: { available: number };
  users_and_listings: { new_users: number; sold_listings: number };
};

beforeAll(async () => {
  harness = await getHarness();
});

beforeEach(async () => {
  await harness.reset();
  eventHub().reset();
  gateway = new FakePaymentGateway();
  setPaymentGateway(gateway);
});

afterAll(() => {
  setPaymentGateway(undefined);
});

async function adminClient(): Promise<{ client: Client; userId: string }> {
  const admin = await registerUser(harness, { name: "Admin Uji" });
  await makeAdmin(harness, admin.userId);
  return { client: admin.client, userId: admin.userId };
}

async function auditActions(): Promise<string[]> {
  const rows = await harness.sql<
    Array<{ action: string }>
  >`select action from admin_audit_logs order by created_at`;
  return rows.map((row) => row.action);
}

describe("admin users", () => {
  test("suspend archives listings, revokes sessions, and unsuspend restores access", async () => {
    const admin = await adminClient();
    const seller = await makeSeller(harness);
    const product = await publishedListing(seller.client, await masterIds(harness));

    const forbidden = await seller.client.get<ErrorBody>("/api/v1/admin/users");
    expect(forbidden.status).toBe(403);

    const list = await admin.client.get<Paged<{ id: string }>>(`/api/v1/admin/users?q=${seller.username}`);
    expect(list.status).toBe(200);
    expect(list.body.data.map((row) => row.id)).toEqual([seller.userId]);

    const short = await admin.client.post<ErrorBody>(`/api/v1/admin/users/${seller.userId}/suspend`, {
      reason: "x",
    });
    expect(short.status).toBe(422);

    const suspended = await admin.client.post<DataBody<AdminUser>>(
      `/api/v1/admin/users/${seller.userId}/suspend`,
      { reason: "Penipuan berulang" },
    );
    expect(suspended.status).toBe(200);
    expect(suspended.body.data.status).toBe("suspended");
    expect(suspended.body.data.stats.active_listings).toBe(0);
    const [row] = await harness.sql<
      Array<{ status: string }>
    >`select status from products where id = ${product.id}`;
    expect(row?.status).toBe("archived");
    expect((await seller.client.get("/api/v1/users/me")).status).toBe(401);

    const again = await admin.client.post<ErrorBody>(`/api/v1/admin/users/${seller.userId}/suspend`, {
      reason: "Penipuan berulang",
    });
    expect(again.status).toBe(409);

    const selfSuspend = await admin.client.post<ErrorBody>(`/api/v1/admin/users/${admin.userId}/suspend`, {
      reason: "Coba bekukan diri sendiri",
    });
    expect(selfSuspend.status).toBe(403);

    const restored = await admin.client.post<DataBody<AdminUser>>(
      `/api/v1/admin/users/${seller.userId}/unsuspend`,
      {},
    );
    expect(restored.status).toBe(200);
    expect(restored.body.data.status).toBe("active");
    expect(restored.body.data.suspended_reason).toBeNull();

    const emails = await harness.deliverEmails();
    expect(emails.some((email) => email.subject === "Akun kamu dibekukan")).toBe(true);
    expect(await auditActions()).toEqual(["user.suspend", "user.unsuspend"]);
  });

  test("admin sets a new password: sessions revoked, old password rejected, user emailed", async () => {
    const admin = await adminClient();
    const member = await registerUser(harness);
    const otherAdmin = await registerUser(harness);
    await makeAdmin(harness, otherAdmin.userId);
    expect((await member.client.get("/api/v1/users/me")).status).toBe(200);

    const weak = await admin.client.post<ErrorBody>(`/api/v1/admin/users/${member.userId}/password`, {
      password: "short",
    });
    expect(weak.status).toBe(422);

    const forbiddenRole = await member.client.post<ErrorBody>(
      `/api/v1/admin/users/${otherAdmin.userId}/password`,
      { password: "Password-Baru-Admin-2026" },
    );
    expect(forbiddenRole.status).toBe(403);

    const self = await admin.client.post<ErrorBody>(`/api/v1/admin/users/${admin.userId}/password`, {
      password: "Password-Baru-Admin-2026",
    });
    expect(self.status).toBe(403);

    const changed = await admin.client.post<DataBody<AdminUser>>(
      `/api/v1/admin/users/${member.userId}/password`,
      { password: "Password-Baru-Member-2026" },
    );
    expect(changed.status).toBe(200);
    expect((await member.client.get("/api/v1/users/me")).status).toBe(401);

    const fresh = new TestClient(harness, "10.9.0.1");
    const oldLogin = await fresh.post<ErrorBody>("/api/v1/auth/login", {
      email: member.email,
      password: member.password,
    });
    expect(oldLogin.status).toBe(401);
    const newLogin = await fresh.post("/api/v1/auth/login", {
      email: member.email,
      password: "Password-Baru-Member-2026",
    });
    expect(newLogin.status).toBe(200);

    const otherAdminChanged = await admin.client.post<DataBody<AdminUser>>(
      `/api/v1/admin/users/${otherAdmin.userId}/password`,
      { password: "Password-Baru-Admin-2026" },
    );
    expect(otherAdminChanged.status).toBe(200);

    const emails = await harness.deliverEmails();
    expect(emails.filter((email) => email.subject === "Password kamu diubah oleh admin")).toHaveLength(2);
    expect(await auditActions()).toEqual(["user.password_set", "user.password_set"]);
    const [log] = await harness.sql<
      Array<{ before: unknown; after: Record<string, unknown> }>
    >`select before, after from admin_audit_logs where target_id = ${member.userId}`;
    expect(log?.before).toBeNull();
    expect(JSON.stringify(log?.after)).not.toContain("Password-Baru");
  });

  test("admin verifies an email manually once", async () => {
    const admin = await adminClient();
    const member = await registerUser(harness, { verify: false });
    const before = await admin.client.get<DataBody<{ email_verified: boolean }>>(
      `/api/v1/admin/users/${member.userId}`,
    );
    expect(before.body.data.email_verified).toBe(false);

    const verified = await admin.client.post<DataBody<{ email_verified: boolean }>>(
      `/api/v1/admin/users/${member.userId}/verify-email`,
      {},
    );
    expect(verified.status).toBe(200);
    expect(verified.body.data.email_verified).toBe(true);
    const [token] = await harness.sql<Array<{ open: number }>>`
      select count(*)::int as open from user_tokens
      where user_id = ${member.userId} and type = 'email_verification' and used_at is null`;
    expect(token?.open).toBe(0);
    const me = await member.client.get<DataBody<{ flags: { email_verified: boolean } }>>("/api/v1/auth/me");
    expect(me.body.data.flags.email_verified).toBe(true);

    const again = await admin.client.post<ErrorBody>(`/api/v1/admin/users/${member.userId}/verify-email`, {});
    expect(again.status).toBe(409);
    expect(await auditActions()).toEqual(["user.email_verify"]);
  });

  test("detail shows wallet, stats, and recent orders", async () => {
    const admin = await adminClient();
    const context = await completedOrder(harness, gateway);
    const detail = await admin.client.get<DataBody<AdminUser>>(
      `/api/v1/admin/users/${context.seller.userId}`,
    );
    expect(detail.status).toBe(200);
    expect(detail.body.data.wallet.available).toBe(210_000);
    expect(detail.body.data.stats.completed_sales).toBe(1);
    expect(detail.body.data.recent_orders[0]?.order_number).toBe(context.order.order_number);
    expect(detail.body.data.recent_orders[0]?.role).toBe("selling");
  });
});

describe("admin orders", () => {
  test("search and detail include address and ledger", async () => {
    const admin = await adminClient();
    const context = await completedOrder(harness, gateway);
    const search = await admin.client.get<Paged<{ order_number: string }>>(
      `/api/v1/admin/orders?q=${context.order.order_number}`,
    );
    expect(search.status).toBe(200);
    expect(search.body.meta.total).toBe(1);

    const byStatus = await admin.client.get<Paged<{ order_number: string }>>(
      "/api/v1/admin/orders?status=paid",
    );
    expect(byStatus.body.meta.total).toBe(0);

    const detail = await admin.client.get<DataBody<AdminOrder>>(
      `/api/v1/admin/orders/${context.order.order_number}`,
    );
    expect(detail.status).toBe(200);
    expect(detail.body.data.shipping_address?.full_address).toBe("Jl. Dago No. 1");
    expect(detail.body.data.platform_fee_amount).toBe(10_000);
    expect(detail.body.data.ledger.map((entry) => entry.entry_type)).toContain("escrow_release");
  });
});

describe("master data", () => {
  test("category CRUD keeps redirects, reindexes search, and protects used rows", async () => {
    const admin = await adminClient();
    const ids = await masterIds(harness);
    const seller = await makeSeller(harness);
    const product = await publishedListing(seller.client, ids);

    const categories = await admin.client.get<DataBody<Category[]>>("/api/v1/admin/categories");
    const kaos = categories.body.data.find((category) => category.id === ids.categoryId);
    expect(kaos?.product_count).toBe(1);

    const renamed = await admin.client.patch<DataBody<Category>>(
      `/api/v1/admin/categories/${ids.categoryId}`,
      {
        name: "Kaos Oblong",
        slug: "kaos-oblong",
      },
    );
    expect(renamed.status).toBe(200);
    const [redirect] = await harness.sql<Array<{ to_path: string }>>`
      select to_path from url_redirects where from_path = '/categories/kaos'`;
    expect(redirect?.to_path).toBe("/categories/kaos-oblong");
    expect(await harness.queue.drain("product.reindex-search")).toBe(1);
    const [vector] = await harness.sql<Array<{ matches: boolean }>>`
      select search_vector @@ to_tsquery('simple', 'oblong') as matches from products where id = ${product.id}`;
    expect(vector?.matches).toBe(true);

    const inUse = await admin.client.delete<ErrorBody>(`/api/v1/admin/categories/${ids.categoryId}`);
    expect(inUse.status).toBe(409);
    expect(inUse.body.error.code).toBe("MASTER_DATA_IN_USE");

    const root = categories.body.data.find((category) => category.parent_id === null);
    const missingGroup = await admin.client.post<ErrorBody>("/api/v1/admin/categories", {
      parent_id: root?.id,
      name: "Polo",
    });
    expect(missingGroup.status).toBe(422);

    const created = await admin.client.post<DataBody<Category>>("/api/v1/admin/categories", {
      parent_id: root?.id,
      name: "Kaos Polo",
      size_group: "clothing",
    });
    expect(created.status).toBe(201);
    expect(created.body.data.slug).toBe("kaos-polo");

    const duplicate = await admin.client.post<ErrorBody>("/api/v1/admin/categories", {
      parent_id: root?.id,
      name: "Kaos Polo",
      size_group: "clothing",
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("SLUG_TAKEN");

    const removed = await admin.client.delete(
      `/api/v1/admin/categories/${created.body.data.id}?reason=Duplikat`,
    );
    expect(removed.status).toBe(204);
    expect(await auditActions()).toEqual(["category.update", "category.create", "category.delete"]);
  });

  test("colors, sizes, and styles validate and audit", async () => {
    const admin = await adminClient();
    const badHex = await admin.client.post<ErrorBody>("/api/v1/admin/colors", {
      name: "Salem",
      hex: "salmon",
    });
    expect(badHex.status).toBe(422);
    const color = await admin.client.post<DataBody<{ id: string; hex: string }>>("/api/v1/admin/colors", {
      name: "Salem",
      hex: "#fa8072",
    });
    expect(color.status).toBe(201);
    expect(color.body.data.hex).toBe("#FA8072");

    const size = await admin.client.post<DataBody<{ id: string; slug: string }>>("/api/v1/admin/sizes", {
      size_group: "shoes",
      label: "EU 47",
    });
    expect(size.status).toBe(201);
    expect(size.body.data.slug).toBe("eu-47");

    const style = await admin.client.post<DataBody<{ id: string }>>("/api/v1/admin/styles", {
      name: "Bohemian",
    });
    expect(style.status).toBe(201);
    const hidden = await admin.client.patch<DataBody<{ is_active: boolean }>>(
      `/api/v1/admin/styles/${style.body.data.id}`,
      { is_active: false },
    );
    expect(hidden.body.data.is_active).toBe(false);
    const publicStyles = await new TestClient(harness).get<DataBody<Array<{ id: string }>>>("/api/v1/styles");
    expect(publicStyles.body.data.some((row) => row.id === style.body.data.id)).toBe(false);

    expect(await auditActions()).toEqual(["color.create", "size.create", "style.create", "style.update"]);
  });
});

describe("dashboard and exports", () => {
  test("dashboard reflects paid and completed orders", async () => {
    const admin = await adminClient();
    await completedOrder(harness, gateway);
    const dashboard = await admin.client.get<DataBody<Dashboard>>("/api/v1/admin/dashboard?period=day");
    expect(dashboard.status).toBe(200);
    const data = dashboard.body.data;
    expect(data.transactions.gmv).toBe(220_000);
    expect(data.transactions.paid_orders).toBe(1);
    expect(data.transactions.fee_revenue).toBe(10_000);
    expect(data.transactions.daily).toHaveLength(1);
    expect(data.money_held.available).toBe(210_000);
    expect(data.users_and_listings.sold_listings).toBe(1);

    const week = await admin.client.get<DataBody<Dashboard>>("/api/v1/admin/dashboard");
    expect(week.body.data.transactions.daily).toHaveLength(7);
  });

  test("CSV exports stream rows, guard formulas, and write audit logs", async () => {
    const admin = await adminClient();
    const context = await completedOrder(harness, gateway);
    await harness.sql`update orders set product_snapshot = jsonb_set(product_snapshot, '{title}', '"=HYPERLINK(1)"')
      where order_number = ${context.order.order_number}`;
    const today = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);

    const orders = await admin.client.get<string>(`/api/v1/admin/exports/orders?from=${today}&to=${today}`);
    expect(orders.status).toBe(200);
    expect(orders.headers.get("content-type")).toContain("text/csv");
    expect(orders.headers.get("content-disposition")).toContain(`orders_${today}_${today}.csv`);
    const lines = orders.body.replace("﻿", "").trim().split("\r\n");
    expect(lines[0]?.startsWith("order_number,created_at")).toBe(true);
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain(context.order.order_number);
    expect(lines[1]).toContain("'=HYPERLINK(1)");

    const ledger = await admin.client.get<string>(`/api/v1/admin/exports/ledger?from=${today}&to=${today}`);
    expect(ledger.body.trim().split("\r\n").length).toBeGreaterThan(2);

    const invalid = await admin.client.get<ErrorBody>(
      `/api/v1/admin/exports/withdrawals?from=${today}&to=2020-01-01`,
    );
    expect(invalid.status).toBe(422);

    expect(await auditActions()).toEqual(["export.download", "export.download"]);
  });
});

describe("account deletion", () => {
  test("blocks while orders or balances are active", async () => {
    const context = await paidOrder(harness, gateway);
    const check =
      await context.buyer.client.get<DataBody<{ allowed: boolean; blockers: { active_orders: number } }>>(
        "/api/v1/users/me/delete",
      );
    expect(check.body.data.allowed).toBe(false);
    expect(check.body.data.blockers.active_orders).toBe(1);
    const blocked = await context.buyer.client.post<ErrorBody>("/api/v1/users/me/delete", {
      password: "Sangat-Rahasia-2026",
      confirmation: "HAPUS",
    });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe("ACCOUNT_DELETE_BLOCKED");
  });

  test("anonymizes the account, archives listings, and removes photos", async () => {
    const seller = await makeSeller(harness);
    const [me] = await harness.sql<
      Array<{ email: string }>
    >`select email from users where id = ${seller.userId}`;
    const product = await publishedListing(seller.client, await masterIds(harness));

    const wrongText = await seller.client.post<ErrorBody>("/api/v1/users/me/delete", {
      password: "Sangat-Rahasia-2026",
      confirmation: "hapus",
    });
    expect(wrongText.status).toBe(422);
    const wrongPassword = await seller.client.post<ErrorBody>("/api/v1/users/me/delete", {
      password: "salah-sekali-123",
      confirmation: "HAPUS",
    });
    expect(wrongPassword.status).toBe(422);
    expect(wrongPassword.body.error.code).toBe("PASSWORD_INCORRECT");

    const deleted = await seller.client.post("/api/v1/users/me/delete", {
      password: "Sangat-Rahasia-2026",
      confirmation: "HAPUS",
    });
    expect(deleted.status).toBe(200);
    expect((await seller.client.get("/api/v1/users/me")).status).toBe(401);

    const [user] = await harness.sql<
      Array<{ name: string; email: string; username: string | null; phone: string | null; status: string }>
    >`select name, email, username, phone, status from users where id = ${seller.userId}`;
    expect(user).toEqual({
      name: "Pengguna Dihapus",
      email: `deleted+${seller.userId}@invalid.local`,
      username: null,
      phone: null,
      status: "deleted",
    });
    const [listing] = await harness.sql<Array<{ status: string; images: number }>>`
      select status, (select count(*)::int from product_images where product_id = p.id) as images
      from products p where id = ${product.id}`;
    expect(listing).toEqual({ status: "archived", images: 0 });
    const [addresses] = await harness.sql<Array<{ total: number }>>`
      select count(*)::int as total from user_addresses where user_id = ${seller.userId}`;
    expect(addresses?.total).toBe(0);
    expect(harness.storage.keys("public")).toHaveLength(0);

    const emails = await harness.deliverEmails();
    expect(
      emails.some((email) => email.to === me?.email && email.subject === "Akun kamu sudah dihapus"),
    ).toBe(true);
    const login = await new TestClient(harness).post<ErrorBody>("/api/v1/auth/login", {
      email: me?.email,
      password: "Sangat-Rahasia-2026",
    });
    expect(login.status).toBe(401);
    expect(await auditActions()).toEqual(["user.self_delete"]);
  });
});
