import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { eventHub, type SseEvent } from "../../src/lib/events/hub";
import { advanceClockForTesting, setClockForTesting } from "../../src/lib/time/clock";
import * as corpus from "../fixtures/media/corpus";
import { makeSeller, masterIds, publishedListing } from "../helpers/catalog";
import { type DataBody, type ErrorBody, makeAdmin, registerUser, type TestClient } from "../helpers/client";
import { getHarness, type Harness } from "../helpers/harness";

let harness: Harness;

beforeAll(async () => {
  harness = await getHarness();
});

beforeEach(async () => {
  await harness.reset();
  eventHub().reset();
});

type Offer = {
  id: string;
  status: string;
  amount: number;
  counter_round: number;
  offered_by_role: string;
  can_respond: boolean;
  can_counter: boolean;
};
type OfferResult = { conversation_id: string; offer: Offer };
type Message = {
  id: string;
  type: string;
  body: string | null;
  sender_id: string | null;
  offer: Offer | null;
  attachments: Array<{ media_id: string; thumb_url: string }>;
};
type Detail = {
  id: string;
  role: string;
  unread_count: number;
  can_send: boolean;
  closed_reason: string | null;
  active_offer: Offer | null;
  offer_rules: { min_amount: number; max_amount: number; can_offer: boolean };
};
type Page<T> = { data: T[]; meta: { next_cursor?: string | null; total?: number } };

async function setup(price = 100_000) {
  const ids = await masterIds(harness);
  const seller = await makeSeller(harness);
  const product = await publishedListing(seller.client, ids, { price, original_price: null });
  const buyer = await registerUser(harness, { name: "Budi Pembeli" });
  return { ids, seller, product, buyer };
}

async function openConversation(buyer: TestClient, productId: string): Promise<Detail> {
  const response = await buyer.post<DataBody<Detail>>("/api/v1/conversations", { product_id: productId });
  expect(response.status).toBe(200);
  return response.body.data;
}

function collect(userId: string): SseEvent[] {
  const events: SseEvent[] = [];
  eventHub().subscribe(userId, (event) => events.push(event));
  return events;
}

describe("conversations", () => {
  test("buyer starts a chat, messages flow, and read state updates", async () => {
    const { seller, product, buyer } = await setup();
    const sellerEvents = collect(seller.userId);
    expect(
      (await seller.client.post<ErrorBody>("/api/v1/conversations", { product_id: product.id })).body.error
        .code,
    ).toBe("CANNOT_CHAT_OWN_PRODUCT");

    const conversation = await openConversation(buyer.client, product.id);
    expect(conversation.role).toBe("buying");
    expect(conversation.can_send).toBe(true);
    expect((await openConversation(buyer.client, product.id)).id).toBe(conversation.id);

    const empty = await seller.client.get<Page<Detail>>("/api/v1/conversations?role=selling");
    expect(empty.body.data).toHaveLength(0);

    const sent = await buyer.client.post<DataBody<Message>>(
      `/api/v1/conversations/${conversation.id}/messages`,
      {
        body: "  Halo kak, masih ada?  ",
      },
    );
    expect(sent.status).toBe(201);
    expect(sent.body.data.body).toBe("Halo kak, masih ada?");
    expect(sellerEvents.some((event) => event.type === "message.created")).toBe(true);

    const inbox = await seller.client.get<Page<Detail>>("/api/v1/conversations?role=selling");
    expect(inbox.body.data).toHaveLength(1);
    expect(inbox.body.data[0]?.unread_count).toBe(1);
    const unread = await seller.client.get<DataBody<{ conversations: number }>>(
      "/api/v1/conversations/unread-count",
    );
    expect(unread.body.data.conversations).toBe(1);
    expect(
      (await seller.client.get<Page<Detail>>("/api/v1/conversations?role=buying")).body.data,
    ).toHaveLength(0);

    const buyerEvents = collect(buyer.userId);
    expect((await seller.client.post(`/api/v1/conversations/${conversation.id}/read`)).status).toBe(200);
    expect(buyerEvents.some((event) => event.type === "message.read")).toBe(true);
    const after = await seller.client.get<DataBody<{ conversations: number }>>(
      "/api/v1/conversations/unread-count",
    );
    expect(after.body.data.conversations).toBe(0);

    await seller.client.post(`/api/v1/conversations/${conversation.id}/messages`, { body: "Masih, kak." });
    const messages = await buyer.client.get<Page<Message>>(
      `/api/v1/conversations/${conversation.id}/messages?limit=1`,
    );
    expect(messages.body.data[0]?.body).toBe("Masih, kak.");
    const older = await buyer.client.get<Page<Message>>(
      `/api/v1/conversations/${conversation.id}/messages?limit=1&cursor=${messages.body.meta.next_cursor}`,
    );
    expect(older.body.data[0]?.body).toBe("Halo kak, masih ada?");

    const outsider = await registerUser(harness);
    expect((await outsider.client.get(`/api/v1/conversations/${conversation.id}`)).status).toBe(404);
    expect(
      (await outsider.client.post(`/api/v1/conversations/${conversation.id}/messages`, { body: "hai" }))
        .status,
    ).toBe(404);
    const unverified = await registerUser(harness, { verify: false });
    expect((await unverified.client.get("/api/v1/conversations")).status).toBe(403);
  });

  test("chat photos are stored privately and served only to participants", async () => {
    const { product, buyer, seller } = await setup();
    const conversation = await openConversation(buyer.client, product.id);
    const form = new FormData();
    const jpeg = new Uint8Array(await corpus.validJpeg());
    form.append("file", new File([jpeg], "a.jpg", { type: "image/jpeg" }));
    form.append("file", new File([jpeg], "b.jpg", { type: "image/jpeg" }));
    const sent = await buyer.client.request<DataBody<Message>>(
      "POST",
      `/api/v1/conversations/${conversation.id}/messages/images`,
      { form },
    );
    expect(sent.status).toBe(201);
    expect(sent.body.data.type).toBe("image");
    expect(sent.body.data.attachments).toHaveLength(2);
    expect(harness.storage.buckets.private.size).toBe(6);
    expect(harness.storage.buckets.public.size).toBe(3);

    const mediaId = sent.body.data.attachments[0]?.media_id;
    const path = `/api/v1/media/private/${mediaId}/thumb`;
    const own = await seller.client.get(path);
    expect(own.status).toBe(200);
    expect(own.headers.get("content-type")).toBe("image/webp");
    expect(own.headers.get("cache-control")).toBe("private, no-store");
    expect(own.headers.get("content-security-policy")).toBe("default-src 'none'");

    const outsider = await registerUser(harness);
    expect((await outsider.client.get(path)).status).toBe(404);
    const admin = await registerUser(harness);
    await makeAdmin(harness, admin.userId);
    expect((await admin.client.get(path)).status).toBe(404);

    const tooMany = new FormData();
    for (let index = 0; index < 6; index += 1) tooMany.append("file", new File([jpeg], `${index}.jpg`));
    const rejected = await buyer.client.request<ErrorBody>(
      "POST",
      `/api/v1/conversations/${conversation.id}/messages/images`,
      { form: tooMany },
    );
    expect(rejected.body.error.code).toBe("TOO_MANY_FILES");
  });

  test("chat closes 30 days after the product is sold", async () => {
    const { product, buyer } = await setup();
    const conversation = await openConversation(buyer.client, product.id);
    await harness.sql`update products set status = 'sold', sold_at = now() - interval '31 days' where id = ${product.id}`;
    const detail = await buyer.client.get<DataBody<Detail>>(`/api/v1/conversations/${conversation.id}`);
    expect(detail.body.data.closed_reason).toBe("sold_long_ago");
    const sent = await buyer.client.post<ErrorBody>(`/api/v1/conversations/${conversation.id}/messages`, {
      body: "Halo",
    });
    expect(sent.body.error.code).toBe("CONVERSATION_CLOSED");
  });
});

describe("offers", () => {
  test("validates bounds and runs the counter chain to acceptance", async () => {
    const { product, buyer, seller } = await setup(100_000);
    const offerPath = `/api/v1/products/${product.id}/offers`;
    expect((await buyer.client.post<ErrorBody>(offerPath, { amount: 49_999 })).body.error.code).toBe(
      "OFFER_TOO_LOW",
    );
    expect((await buyer.client.post<ErrorBody>(offerPath, { amount: 100_000 })).body.error.code).toBe(
      "OFFER_TOO_HIGH",
    );
    expect((await seller.client.post<ErrorBody>(offerPath, { amount: 80_000 })).body.error.code).toBe(
      "OFFER_NOT_ALLOWED",
    );

    const created = await buyer.client.post<DataBody<OfferResult>>(offerPath, { amount: 60_000 });
    expect(created.status).toBe(201);
    expect(created.body.data.offer).toMatchObject({
      status: "pending",
      counter_round: 0,
      can_respond: false,
    });
    expect((await buyer.client.post<ErrorBody>(offerPath, { amount: 65_000 })).body.error.code).toBe(
      "OFFER_PENDING_EXISTS",
    );
    expect(harness.queue.find("offer.expire")).toHaveLength(1);
    const notifications =
      await seller.client.get<Page<{ type: string; title: string }>>("/api/v1/notifications");
    expect(notifications.body.data[0]).toMatchObject({ type: "offer", title: "Tawaran baru" });
    const emails = await harness.deliverEmails();
    expect(emails.some((email) => email.subject === "Tawaran baru")).toBe(true);

    let offerId = created.body.data.offer.id;
    expect((await buyer.client.post(`/api/v1/offers/${offerId}/respond`, { action: "accept" })).status).toBe(
      403,
    );
    const sellerCounter = await seller.client.post<DataBody<OfferResult>>(
      `/api/v1/offers/${offerId}/respond`,
      {
        action: "counter",
        amount: 90_000,
      },
    );
    expect(sellerCounter.body.data.offer).toMatchObject({ counter_round: 1, offered_by_role: "seller" });
    offerId = sellerCounter.body.data.offer.id;
    const same = await buyer.client.post<ErrorBody>(`/api/v1/offers/${offerId}/respond`, {
      action: "counter",
      amount: 90_000,
    });
    expect(same.status).toBe(422);
    offerId = (
      await buyer.client.post<DataBody<OfferResult>>(`/api/v1/offers/${offerId}/respond`, {
        action: "counter",
        amount: 75_000,
      })
    ).body.data.offer.id;
    offerId = (
      await seller.client.post<DataBody<OfferResult>>(`/api/v1/offers/${offerId}/respond`, {
        action: "counter",
        amount: 85_000,
      })
    ).body.data.offer.id;
    const detail = await buyer.client.get<DataBody<Detail>>(
      `/api/v1/conversations/${created.body.data.conversation_id}`,
    );
    expect(detail.body.data.active_offer).toMatchObject({
      id: offerId,
      can_respond: true,
      can_counter: false,
    });
    const limit = await buyer.client.post<ErrorBody>(`/api/v1/offers/${offerId}/respond`, {
      action: "counter",
      amount: 80_000,
    });
    expect(limit.body.error.code).toBe("OFFER_COUNTER_LIMIT");

    const accepted = await buyer.client.post<DataBody<OfferResult>>(`/api/v1/offers/${offerId}/respond`, {
      action: "accept",
    });
    expect(accepted.body.data.offer.status).toBe("accepted");
    expect(harness.queue.find("offer.accepted-expire")).toHaveLength(1);
    expect(harness.queue.find("offer.accepted-expiring-reminder")).toHaveLength(1);
    const again = await buyer.client.post<ErrorBody>(`/api/v1/offers/${offerId}/respond`, {
      action: "reject",
    });
    expect(again.status).toBe(409);

    const messages = await seller.client.get<Page<Message>>(
      `/api/v1/conversations/${created.body.data.conversation_id}/messages`,
    );
    expect(messages.body.data.map((message) => message.type)).toEqual([
      "system",
      "offer",
      "offer",
      "offer",
      "offer",
    ]);
    expect(messages.body.data[0]?.body).toContain("Rp85.000 diterima");
  });

  test("pending and accepted offers expire through jobs and the sweep", async () => {
    setClockForTesting(new Date());
    const { product, buyer, seller } = await setup(100_000);
    const created = await buyer.client.post<DataBody<OfferResult>>(`/api/v1/products/${product.id}/offers`, {
      amount: 70_000,
    });
    const offerId = created.body.data.offer.id;
    await harness.queue.run("offer.expire", { offer_id: offerId });
    expect((await harness.sql`select status from price_offers where id = ${offerId}`)[0]?.status).toBe(
      "pending",
    );

    advanceClockForTesting(25 * 60 * 60_000);
    const late = await seller.client.post<ErrorBody>(`/api/v1/offers/${offerId}/respond`, {
      action: "accept",
    });
    expect(late.body.error.code).toBe("OFFER_EXPIRED");
    expect((await harness.sql`select status from price_offers where id = ${offerId}`)[0]?.status).toBe(
      "expired",
    );

    const second = await buyer.client.post<DataBody<OfferResult>>(`/api/v1/products/${product.id}/offers`, {
      amount: 80_000,
    });
    await seller.client.post(`/api/v1/offers/${second.body.data.offer.id}/respond`, { action: "accept" });
    advanceClockForTesting(25 * 60 * 60_000);
    await harness.queue.run("order.sweep-timers");
    expect(
      (await harness.sql`select status from price_offers where id = ${second.body.data.offer.id}`)[0]?.status,
    ).toBe("expired");
  });

  test("limits new offers per product per day and respects vacation", async () => {
    const { product, buyer, seller } = await setup(100_000);
    const path = `/api/v1/products/${product.id}/offers`;
    for (const amount of [60_000, 61_000, 62_000]) {
      const created = await buyer.client.post<DataBody<OfferResult>>(path, { amount });
      expect(created.status).toBe(201);
      await seller.client.post(`/api/v1/offers/${created.body.data.offer.id}/respond`, { action: "reject" });
    }
    expect((await buyer.client.post<ErrorBody>(path, { amount: 63_000 })).body.error.code).toBe(
      "OFFER_LIMIT_REACHED",
    );

    const other = await registerUser(harness);
    await harness.sql`
      update users set vacation_starts_at = now() - interval '1 day', vacation_ends_at = now() + interval '3 days'
      where id = ${seller.userId}
    `;
    expect((await other.client.post<ErrorBody>(path, { amount: 70_000 })).body.error.code).toBe(
      "SELLER_ON_VACATION",
    );
  });
});

describe("blocks", () => {
  test("blocking stops chat and offers both ways", async () => {
    const { product, buyer, seller } = await setup();
    const conversation = await openConversation(buyer.client, product.id);
    expect(
      (await seller.client.put<ErrorBody>(`/api/v1/users/me/blocks/${seller.userId}`)).body.error.code,
    ).toBe("CANNOT_BLOCK_SELF");
    expect((await seller.client.put(`/api/v1/users/me/blocks/${buyer.userId}`)).status).toBe(200);
    const list = await seller.client.get<DataBody<Array<{ id: string }>>>("/api/v1/users/me/blocks");
    expect(list.body.data.map((user) => user.id)).toEqual([buyer.userId]);

    const sent = await buyer.client.post<ErrorBody>(`/api/v1/conversations/${conversation.id}/messages`, {
      body: "Halo",
    });
    expect(sent.body.error.code).toBe("USER_BLOCKED");
    const offer = await buyer.client.post<ErrorBody>(`/api/v1/products/${product.id}/offers`, {
      amount: 80_000,
    });
    expect(offer.body.error.code).toBe("USER_BLOCKED");
    const detail = await seller.client.get<DataBody<Detail & { blocked_by_me: boolean }>>(
      `/api/v1/conversations/${conversation.id}`,
    );
    expect(detail.body.data).toMatchObject({
      can_send: false,
      closed_reason: "blocked",
      blocked_by_me: true,
    });

    expect((await seller.client.delete(`/api/v1/users/me/blocks/${buyer.userId}`)).status).toBe(200);
    expect(
      (await buyer.client.post(`/api/v1/conversations/${conversation.id}/messages`, { body: "Halo" })).status,
    ).toBe(201);
  });
});

describe("reports", () => {
  test("participants report messages with context and admins resolve them", async () => {
    const { product, buyer, seller } = await setup();
    const conversation = await openConversation(buyer.client, product.id);
    const messageIds: string[] = [];
    for (let index = 0; index < 13; index += 1) {
      const client = index % 2 === 0 ? seller.client : buyer.client;
      const sent = await client.post<DataBody<Message>>(`/api/v1/conversations/${conversation.id}/messages`, {
        body: `Pesan ${index}`,
      });
      messageIds.push(sent.body.data.id);
    }
    const target = messageIds[12] as string;
    const outsider = await registerUser(harness);
    expect(
      (
        await outsider.client.post("/api/v1/reports", {
          target_type: "message",
          target_id: target,
          reason: "scam",
        })
      ).status,
    ).toBe(404);
    const report = await buyer.client.post<DataBody<{ id: string; status: string }>>("/api/v1/reports", {
      target_type: "message",
      target_id: target,
      reason: "scam",
      note: "Minta transfer di luar aplikasi",
    });
    expect(report.status).toBe(201);
    const duplicate = await buyer.client.post<DataBody<{ id: string }>>("/api/v1/reports", {
      target_type: "message",
      target_id: target,
      reason: "spam",
    });
    expect(duplicate.body.data.id).toBe(report.body.data.id);
    const own = await seller.client.post("/api/v1/reports", {
      target_type: "message",
      target_id: target,
      reason: "spam",
    });
    expect(own.status).toBe(403);
    const productReport = await outsider.client.post("/api/v1/reports", {
      target_type: "product",
      target_id: product.id,
      reason: "counterfeit",
    });
    expect(productReport.status).toBe(201);

    expect((await buyer.client.get("/api/v1/admin/reports")).status).toBe(403);
    const admin = await registerUser(harness);
    await makeAdmin(harness, admin.userId);
    const queue = await admin.client.get<Page<{ id: string; target_label: string }>>(
      "/api/v1/admin/reports?status=open&target_type=message",
    );
    expect(queue.body.data).toHaveLength(1);
    expect(queue.body.data[0]?.target_label).toBe("Pesan 12");

    const detail = await admin.client.get<DataBody<{ context: { messages: Array<{ id: string }> } }>>(
      `/api/v1/admin/reports/${report.body.data.id}`,
    );
    expect(detail.body.data.context.messages).toHaveLength(11);
    expect(detail.body.data.context.messages.at(-1)?.id).toBe(target);
    const audit = await harness.sql`select action from admin_audit_logs where action = 'report.view_chat'`;
    expect(audit).toHaveLength(1);

    const resolved = await admin.client.post<DataBody<{ status: string }>>(
      `/api/v1/admin/reports/${report.body.data.id}/resolve`,
      { status: "actioned", note: "Peringatan dikirim ke penjual" },
    );
    expect(resolved.body.data.status).toBe("actioned");
    const twice = await admin.client.post(`/api/v1/admin/reports/${report.body.data.id}/resolve`, {
      status: "dismissed",
      note: "Ulang",
    });
    expect(twice.status).toBe(409);

    await harness.queue.run("reports.daily-summary");
    const emails = await harness.deliverEmails();
    expect(emails.some((email) => email.subject.includes("Ringkasan laporan harian"))).toBe(true);
  });
});

describe("notifications and digest", () => {
  test("lists, counts, and marks notifications as read", async () => {
    const { product, buyer, seller } = await setup();
    for (const amount of [60_000, 61_000]) {
      const created = await buyer.client.post<DataBody<OfferResult>>(
        `/api/v1/products/${product.id}/offers`,
        {
          amount,
        },
      );
      await seller.client.post(`/api/v1/offers/${created.body.data.offer.id}/respond`, { action: "reject" });
    }
    const count = await buyer.client.get<DataBody<{ unread: number }>>("/api/v1/notifications/unread-count");
    expect(count.body.data.unread).toBe(2);
    const page = await buyer.client.get<Page<{ id: string }>>("/api/v1/notifications?limit=1");
    expect(page.body.meta.next_cursor).toBeTruthy();
    const one = await buyer.client.post<DataBody<{ updated: number; unread: number }>>(
      "/api/v1/notifications/read",
      {
        ids: [page.body.data[0]?.id],
      },
    );
    expect(one.body.data).toEqual({ updated: 1, unread: 1 });
    const invalid = await buyer.client.post("/api/v1/notifications/read", {});
    expect(invalid.status).toBe(422);
    const all = await buyer.client.post<DataBody<{ unread: number }>>("/api/v1/notifications/read", {
      all: true,
    });
    expect(all.body.data.unread).toBe(0);
  });

  test("sends one chat digest per conversation and respects preferences", async () => {
    setClockForTesting(new Date());
    const { product, buyer, seller } = await setup();
    const conversation = await openConversation(buyer.client, product.id);
    const digests = async () =>
      (await harness.deliverEmails()).filter((email) => email.subject.startsWith("Pesan baru tentang"));
    await buyer.client.post(`/api/v1/conversations/${conversation.id}/messages`, { body: "Halo" });
    await harness.queue.run("chat.unread-digest");
    expect(await digests()).toHaveLength(0);

    advanceClockForTesting(16 * 60_000);
    await harness.queue.run("chat.unread-digest");
    await harness.queue.run("chat.unread-digest");
    expect(await digests()).toHaveLength(1);
    const notifications = await seller.client.get<Page<{ type: string }>>("/api/v1/notifications");
    expect(notifications.body.data[0]?.type).toBe("chat");

    harness.emails.length = 0;
    await harness.sql`update users set email_chat_enabled = false where id = ${seller.userId}`;
    advanceClockForTesting(61 * 60_000);
    await buyer.client.post(`/api/v1/conversations/${conversation.id}/messages`, { body: "Kak?" });
    advanceClockForTesting(16 * 60_000);
    await harness.queue.run("chat.unread-digest");
    expect(await digests()).toHaveLength(0);
  });
});

describe("event stream", () => {
  test("streams ready and replays missed events", async () => {
    const { buyer } = await setup();
    eventHub().publish([buyer.userId], "notification.created", { id: "n1" });
    const cookie = [...buyer.client.cookies.entries()].map(([name, value]) => `${name}=${value}`).join("; ");
    const response = await harness.app.request("/api/v1/events/stream", {
      headers: { cookie, "last-event-id": "0", "x-forwarded-for": buyer.client.ip },
    });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    const reader = response.body?.getReader();
    if (!reader) throw new Error("no stream");
    const decoder = new TextDecoder();
    let text = "";
    while (!text.includes("notification.created")) {
      const chunk = await reader.read();
      if (chunk.done) break;
      text += decoder.decode(chunk.value);
    }
    await reader.cancel();
    expect(text).toContain("event: ready");
    expect(text).toContain('"resync":false');
    expect(text).toContain("id: 1");
    expect((await harness.app.request("/api/v1/events/stream")).status).toBe(401);
  });
});
