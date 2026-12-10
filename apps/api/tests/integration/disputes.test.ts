import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { eventHub } from "../../src/lib/events/hub";
import { setPaymentGateway } from "../../src/lib/payments/midtrans";
import { advanceClockForTesting } from "../../src/lib/time/clock";
import { invalidateSettingsCache } from "../../src/modules/settings/service";
import * as corpus from "../fixtures/media/corpus";
import { type DataBody, type ErrorBody, makeAdmin, registerUser, type TestClient } from "../helpers/client";
import { getHarness, type Harness } from "../helpers/harness";
import { completedOrder, type OrderContext, shippedOrder, walletOf } from "../helpers/orders";
import { FakePaymentGateway } from "../helpers/payments";

let harness: Harness;
let gateway: FakePaymentGateway;

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;

type Dispute = {
  id: string;
  status: string;
  viewer_role: string;
  resolution: string | null;
  refund_amount: number | null;
  order: { status: string };
  messages: Array<{ sender_role: string; body: string; attachments: Array<{ large_url: string }> }>;
  actions: Record<string, boolean>;
};
type OrderDetail = {
  status: string;
  auto_complete_at: string | null;
  actions: Record<string, boolean>;
  dispute: { id: string; status: string } | null;
  review: { rating: number } | null;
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

async function adminClient(): Promise<TestClient> {
  const admin = await registerUser(harness, { name: "Admin Sengketa" });
  await makeAdmin(harness, admin.userId);
  return admin.client;
}

async function disputeForm(fields: Record<string, string>, photos = 1): Promise<FormData> {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  for (let index = 0; index < photos; index += 1) {
    form.append("file", new File([new Uint8Array(await corpus.validJpeg())], `bukti-${index}.jpg`));
  }
  return form;
}

async function openDispute(context: OrderContext, reason = "not_as_described", photos = 1) {
  return context.buyer.client.request<DataBody<Dispute> & ErrorBody>(
    "POST",
    `/api/v1/orders/${context.order.order_number}/dispute`,
    {
      form: await disputeForm(
        { reason, description: "Warna jaket berbeda jauh dari foto di listing dan ada noda di lengan." },
        photos,
      ),
    },
  );
}

async function sellerResponds(context: OrderContext, disputeId: string) {
  const response = await context.seller.client.request<DataBody<Dispute>>(
    "POST",
    `/api/v1/disputes/${disputeId}/messages`,
    { form: await disputeForm({ body: "Foto listing sudah sesuai kondisi barang saat dikirim." }, 1) },
  );
  expect(response.status).toBe(201);
  return response.body.data;
}

async function resolve(admin: TestClient, id: string, body: Record<string, unknown>) {
  return admin.post<DataBody<Dispute> & ErrorBody>(`/api/v1/admin/disputes/${id}/resolve`, {
    note: "Keputusan berdasarkan bukti foto kedua pihak.",
    ...body,
  });
}

async function reconcileOk(admin: TestClient) {
  const run = await admin.post<DataBody<{ status: string; mismatches: unknown[] }>>(
    "/api/v1/admin/reconciliation-runs",
  );
  expect(run.body.data.mismatches).toEqual([]);
  expect(run.body.data.status).toBe("ok");
}

describe("disputes", () => {
  test("open, seller response, admin chat access, partial refund ledger", async () => {
    const admin = await adminClient();
    const context = await shippedOrder(harness, gateway);
    const orderPath = `/api/v1/orders/${context.order.order_number}`;
    const before = await context.buyer.client.get<DataBody<OrderDetail>>(orderPath);
    expect(before.body.data.actions.dispute).toBe(true);

    const noEvidence = await openDispute(context, "not_as_described", 0);
    expect(noEvidence.status).toBe(422);
    expect(noEvidence.body.error.code).toBe("DISPUTE_EVIDENCE_REQUIRED");
    const shortText = await context.buyer.client.request<ErrorBody>("POST", `${orderPath}/dispute`, {
      form: await disputeForm({ reason: "other", description: "terlalu pendek" }),
    });
    expect(shortText.status).toBe(422);
    expect(
      (await context.seller.client.request("POST", `${orderPath}/dispute`, { form: await disputeForm({}) }))
        .status,
    ).toBe(422);

    const opened = await openDispute(context);
    expect(opened.status).toBe(201);
    const dispute = opened.body.data;
    expect(dispute.status).toBe("awaiting_seller_response");
    expect(dispute.order.status).toBe("disputed");
    expect(dispute.messages[0]?.attachments).toHaveLength(1);
    expect((await openDispute(context)).body.error.code).toBe("DISPUTE_NOT_ALLOWED");

    const photo = dispute.messages[0]?.attachments[0]?.large_url.replace("http://localhost:3001", "") ?? "";
    expect((await context.seller.client.get(photo)).status).toBe(200);
    const stranger = await registerUser(harness);
    expect((await stranger.client.get(photo)).status).toBe(404);
    expect((await stranger.client.get(`/api/v1/disputes/${dispute.id}`)).status).toBe(404);

    const afterOpen = await context.buyer.client.get<DataBody<OrderDetail>>(orderPath);
    expect(afterOpen.body.data.dispute?.id).toBe(dispute.id);
    expect(afterOpen.body.data.actions.confirm).toBe(false);

    const responded = await sellerResponds(context, dispute.id);
    expect(responded.status).toBe("under_review");
    expect(responded.viewer_role).toBe("seller");

    const [conversation] = await harness.sql<Array<{ id: string }>>`
      insert into conversations (id, product_id, buyer_id, seller_id)
      values (gen_random_uuid(), ${context.product.id}, ${context.buyer.userId}, ${context.seller.userId})
      returning id
    `;
    await harness.sql`
      insert into messages (id, conversation_id, sender_id, type, body)
      values (gen_random_uuid(), ${conversation?.id ?? ""}, ${context.buyer.userId}, 'text', 'Apakah ada noda?')
    `;

    const adminView = await admin.get<DataBody<Dispute & { chat: unknown[] }>>(
      `/api/v1/admin/disputes/${dispute.id}`,
    );
    expect(adminView.status).toBe(200);
    expect(adminView.body.data.chat).toHaveLength(1);
    expect(adminView.body.data.actions.resolve).toBe(true);
    const [audit] = await harness.sql<Array<{ total: number }>>`
      select count(*)::int as total from admin_audit_logs where action = 'dispute.view_chat'
    `;
    expect(audit?.total).toBe(1);
    expect((await admin.get(photo)).status).toBe(200);

    const adminMessage = await admin.request<DataBody<Dispute>>(
      "POST",
      `/api/v1/admin/disputes/${dispute.id}/messages`,
      { form: await disputeForm({ body: "Admin sedang meninjau bukti dari kedua pihak." }, 0) },
    );
    expect(adminMessage.status).toBe(201);

    const invalid = await resolve(admin, dispute.id, {
      resolution: "refund_partial",
      refund_amount: 220_000,
    });
    expect(invalid.body.error.code).toBe("REFUND_AMOUNT_INVALID");
    const partial = await resolve(admin, dispute.id, { resolution: "refund_partial", refund_amount: 50_000 });
    expect(partial.status).toBe(200);
    expect(partial.body.data.status).toBe("resolved");
    expect(partial.body.data.order.status).toBe("partially_refunded");
    expect(await walletOf(harness, context.buyer.userId)).toEqual({
      pending: 0,
      available: 50_000,
      locked: 0,
    });
    expect(await walletOf(harness, context.seller.userId)).toEqual({
      pending: 0,
      available: 162_500,
      locked: 0,
    });
    expect((await resolve(admin, dispute.id, { resolution: "refund_full" })).status).toBe(409);

    const emails = await harness.deliverEmails();
    expect(emails.some((email) => email.subject.startsWith("Komplain diajukan"))).toBe(true);
    expect(emails.some((email) => email.subject.startsWith("Penjual menanggapi komplain"))).toBe(true);
    expect(emails.filter((email) => email.subject.startsWith("Keputusan komplain")).length).toBe(2);
    await reconcileOk(admin);
  });

  test("release to seller and full refund", async () => {
    const admin = await adminClient();
    const released = await shippedOrder(harness, gateway);
    const first = (await openDispute(released, "not_received", 0)).body.data;
    const release = await resolve(admin, first.id, { resolution: "release_to_seller" });
    expect(release.body.data.order.status).toBe("completed");
    expect(await walletOf(harness, released.seller.userId)).toEqual({
      pending: 0,
      available: 210_000,
      locked: 0,
    });

    const refunded = await shippedOrder(harness, gateway);
    const second = (await openDispute(refunded)).body.data;
    const refund = await resolve(admin, second.id, { resolution: "refund_full" });
    expect(refund.body.data.order.status).toBe("refunded");
    expect(refund.body.data.refund_amount).toBe(220_000);
    expect(await walletOf(harness, refunded.buyer.userId)).toEqual({
      pending: 0,
      available: 220_000,
      locked: 0,
    });
    expect(await walletOf(harness, refunded.seller.userId)).toEqual({ pending: 0, available: 0, locked: 0 });
    await reconcileOk(admin);
  });

  test("refund after return requires return shipment and seller confirmation", async () => {
    const admin = await adminClient();
    const context = await shippedOrder(harness, gateway);
    const dispute = (await openDispute(context)).body.data;
    await sellerResponds(context, dispute.id);
    const decided = await resolve(admin, dispute.id, { resolution: "refund_after_return" });
    expect(decided.body.data.status).toBe("awaiting_return");
    expect(decided.body.data.order.status).toBe("disputed");
    expect(harness.queue.find("dispute.return-deadlines")).toHaveLength(1);

    const path = `/api/v1/disputes/${dispute.id}`;
    expect((await context.seller.client.post(`${path}/return-received`)).status).toBe(409);
    expect((await context.buyer.client.post(`${path}/withdraw`)).status).toBe(409);
    const shipped = await context.buyer.client.post<DataBody<Dispute>>(`${path}/return-shipment`, {
      courier_code: "jne",
      tracking_number: "RETUR12345",
    });
    expect(shipped.status).toBe(200);
    expect(shipped.body.data.actions.return_shipment).toBe(false);
    const received = await context.seller.client.post<DataBody<Dispute>>(`${path}/return-received`);
    expect(received.status).toBe(200);
    expect(received.body.data.status).toBe("resolved");
    expect(received.body.data.order.status).toBe("refunded");
    expect(await walletOf(harness, context.buyer.userId)).toEqual({
      pending: 0,
      available: 220_000,
      locked: 0,
    });
    await reconcileOk(admin);
  });

  test("buyer withdraws and seller deadline moves dispute to review", async () => {
    const admin = await adminClient();
    const context = await shippedOrder(harness, gateway);
    const dispute = (await openDispute(context)).body.data;
    advanceClockForTesting(6 * DAY + 20 * HOUR);
    const withdrawn = await context.buyer.client.post<DataBody<Dispute>>(
      `/api/v1/disputes/${dispute.id}/withdraw`,
    );
    expect(withdrawn.body.data.status).toBe("withdrawn");
    expect(withdrawn.body.data.order.status).toBe("shipped");
    const order = await context.buyer.client.get<DataBody<OrderDetail>>(
      `/api/v1/orders/${context.order.order_number}`,
    );
    const autoComplete = new Date(order.body.data.auto_complete_at ?? 0).getTime();
    expect(autoComplete - Date.now()).toBeGreaterThan(6 * DAY + 20 * HOUR + 23 * HOUR);
    expect(order.body.data.actions.dispute).toBe(false);

    const late = await shippedOrder(harness, gateway);
    const lateDispute = (await openDispute(late)).body.data;
    advanceClockForTesting(49 * HOUR);
    await harness.queue.run("order.sweep-timers");
    const reviewed = await admin.get<DataBody<Dispute>>(`/api/v1/disputes/${lateDispute.id}`);
    expect(reviewed.body.data.status).toBe("under_review");
    const queue = await admin.get<DataBody<Array<{ id: string }>>>(
      "/api/v1/admin/disputes?status=under_review",
    );
    expect(queue.body.data.map((item) => item.id)).toContain(lateDispute.id);
    const emails = await harness.deliverEmails();
    expect(emails.some((email) => email.subject.includes("Penjual tidak merespon sengketa"))).toBe(true);
  });
});

describe("reviews", () => {
  test("buyer reviews completed order once within window; admin can hide", async () => {
    const admin = await adminClient();
    const context = await completedOrder(harness, gateway);
    const path = `/api/v1/orders/${context.order.order_number}`;
    const detail = await context.buyer.client.get<DataBody<OrderDetail>>(path);
    expect(detail.body.data.actions.review).toBe(true);
    expect((await context.seller.client.post(`${path}/review`, { rating: 5 })).status).toBe(404);

    const created = await context.buyer.client.post<DataBody<{ id: string; rating: number }>>(
      `${path}/review`,
      {
        rating: 4,
        comment: "Barang sesuai, pengiriman cepat.",
      },
    );
    expect(created.status).toBe(201);
    const again = await context.buyer.client.post<ErrorBody>(`${path}/review`, { rating: 5 });
    expect(again.body.error.code).toBe("REVIEW_ALREADY_EXISTS");
    const after = await context.buyer.client.get<DataBody<OrderDetail>>(path);
    expect(after.body.data.review?.rating).toBe(4);
    expect(after.body.data.actions.review).toBe(false);

    const profile = await context.buyer.client.get<
      DataBody<{ rating_average: number; rating_count: number }>
    >(`/api/v1/sellers/${context.seller.username}`);
    expect(profile.body.data.rating_count).toBe(1);
    expect(profile.body.data.rating_average).toBe(4);

    const hidden = await admin.post<DataBody<{ status: string }>>(
      `/api/v1/admin/reviews/${created.body.data.id}/hide`,
      {
        reason: "Mengandung data pribadi",
      },
    );
    expect(hidden.body.data.status).toBe("hidden");
    const publicList = await context.buyer.client.get<DataBody<unknown[]>>(
      `/api/v1/sellers/${context.seller.username}/reviews`,
    );
    expect(publicList.body.data).toHaveLength(0);
    const adminList = await admin.get<DataBody<unknown[]>>("/api/v1/admin/reviews?status=hidden");
    expect(adminList.body.data).toHaveLength(1);

    await harness.sql`
      insert into platform_settings (key, value, updated_at) values ('review_window_days', '1'::jsonb, now())
      on conflict (key) do update set value = excluded.value
    `;
    invalidateSettingsCache();
    const late = await completedOrder(harness, gateway);
    advanceClockForTesting(2 * DAY);
    const expired = await late.buyer.client.post<ErrorBody>(
      `/api/v1/orders/${late.order.order_number}/review`,
      {
        rating: 5,
      },
    );
    expect(expired.body.error.code).toBe("REVIEW_NOT_ALLOWED");
  });
});
