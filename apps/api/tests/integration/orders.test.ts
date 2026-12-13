import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { eventHub } from "../../src/lib/events/hub";
import { setPaymentGateway } from "../../src/lib/payments/midtrans";
import { advanceClockForTesting, setClockForTesting } from "../../src/lib/time/clock";
import { makeSeller, masterIds, publishedListing } from "../helpers/catalog";
import { type DataBody, type ErrorBody, registerUser, type TestClient } from "../helpers/client";
import { getHarness, type Harness } from "../helpers/harness";
import { FakePaymentGateway, signedNotification } from "../helpers/payments";

let harness: Harness;
let gateway: FakePaymentGateway;

const DAY = 24 * 60 * 60_000;

type OrderDetail = {
  id: string;
  order_number: string;
  status: string;
  item_price: number;
  shipping_cost: number;
  total_amount: number;
  platform_fee_amount: number | null;
  seller_net_amount: number | null;
  shipping_address: { recipient_name: string } | null;
  tracking_number: string | null;
  cancel_reason: string | null;
  payment: { snap_token: string | null } | null;
  actions: Record<string, boolean>;
  events: Array<{ to_status: string }>;
};
type CheckoutResult = { order: OrderDetail; snap_token: string | null; redirect_url: string | null };
type InvoiceBody = {
  status: string;
  payment_state: string;
  paid_at: string | null;
  cancelled_at: string | null;
  total_amount: number;
  payment_type: string | null;
  pay: { snap_token: string; redirect_url: string | null } | null;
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

async function addAddress(client: TestClient): Promise<string> {
  const response = await client.post<DataBody<{ id: string }>>("/api/v1/users/me/addresses", {
    label: "Rumah",
    recipient_name: "Budi Pembeli",
    phone: "081298765432",
    province_code: "32",
    city_code: "32.73",
    district: "Coblong",
    postal_code: "40132",
    full_address: "Jl. Dago No. 1",
  });
  expect(response.status).toBe(201);
  return response.body.data.id;
}

async function setup(overrides: Record<string, unknown> = {}) {
  const ids = await masterIds(harness);
  const seller = await makeSeller(harness);
  const product = await publishedListing(seller.client, ids, {
    price: 200_000,
    original_price: null,
    shipping_cost: 20_000,
    ...overrides,
  });
  const buyer = await registerUser(harness, { name: "Budi Pembeli" });
  const addressId = await addAddress(buyer.client);
  return { ids, seller, product, buyer, addressId };
}

function checkout(client: TestClient, body: Record<string, unknown>, key = `key-${crypto.randomUUID()}`) {
  return client.post<DataBody<CheckoutResult> & ErrorBody>("/api/v1/orders/checkout", body, {
    headers: { "idempotency-key": key },
  });
}

async function wallet(userId: string) {
  const [row] = await harness.sql<
    Array<{ pending_balance: string; available_balance: string; locked_balance: string }>
  >`select pending_balance, available_balance, locked_balance from wallets where user_id = ${userId}`;
  return {
    pending: Number(row?.pending_balance ?? 0),
    available: Number(row?.available_balance ?? 0),
    locked: Number(row?.locked_balance ?? 0),
  };
}

async function productStatus(productId: string): Promise<string> {
  const [row] = await harness.sql<
    Array<{ status: string }>
  >`select status from products where id = ${productId}`;
  return row?.status ?? "missing";
}

async function webhook(payload: Record<string, unknown>) {
  return harness.app.request("/api/v1/webhooks/midtrans", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
}

async function payOrder(orderNumber: string, total: number) {
  const status = gateway.setStatus(orderNumber, "settlement", total);
  const response = await webhook(signedNotification(status));
  expect(response.status).toBe(200);
  return (await response.json()) as { data: { result: string } };
}

async function paidOrder() {
  const context = await setup();
  const created = await checkout(context.buyer.client, {
    product_id: context.product.id,
    address_id: context.addressId,
  });
  expect(created.status).toBe(201);
  const order = created.body.data.order;
  expect((await payOrder(order.order_number, order.total_amount)).data.result).toBe("paid");
  return { ...context, order };
}

describe("checkout", () => {
  test("creates a reserved order with Snap token and replays the same idempotency key", async () => {
    const { seller, product, buyer, addressId } = await setup();
    const key = "checkout-key-0001";
    const created = await checkout(buyer.client, { product_id: product.id, address_id: addressId }, key);
    expect(created.status).toBe(201);
    const order = created.body.data.order;
    expect(order.status).toBe("pending_payment");
    expect(order.order_number).toMatch(/^ORD-\d{6}-[A-Z2-7]{6}$/);
    expect(order.item_price).toBe(200_000);
    expect(order.total_amount).toBe(220_000);
    expect(order.platform_fee_amount).toBeNull();
    expect(created.body.data.snap_token).toBe(`snap-${order.order_number}`);
    expect(order.actions.pay).toBe(true);
    expect(await productStatus(product.id)).toBe("reserved");
    expect(gateway.snapRequests[0]?.grossAmount).toBe(220_000);
    expect(gateway.snapRequests[0]?.items.reduce((sum, item) => sum + item.price * item.quantity, 0)).toBe(
      220_000,
    );
    expect(harness.queue.find("order.expire-payment")).toHaveLength(1);

    const replay = await checkout(buyer.client, { product_id: product.id, address_id: addressId }, key);
    expect(replay.status).toBe(200);
    expect(replay.body.data.order.order_number).toBe(order.order_number);
    expect(gateway.snapRequests).toHaveLength(1);

    const other = await publishedListing(seller.client, await masterIds(harness), {
      title: "Kemeja Flanel Biru",
    });
    const conflict = await checkout(buyer.client, { product_id: other.id, address_id: addressId }, key);
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe("IDEMPOTENCY_CONFLICT");

    const missingKey = await buyer.client.post<ErrorBody>("/api/v1/orders/checkout", {
      product_id: product.id,
      address_id: addressId,
    });
    expect(missingKey.status).toBe(422);

    const sellerView = await seller.client.get<DataBody<OrderDetail>>(`/api/v1/orders/${order.order_number}`);
    expect(sellerView.status).toBe(200);
    expect(sellerView.body.data.shipping_address).toBeNull();
    expect(sellerView.body.data.platform_fee_amount).toBe(10_000);
    expect(sellerView.body.data.seller_net_amount).toBe(210_000);

    const own = await checkout(seller.client, { product_id: product.id, address_id: addressId });
    expect(own.status).toBe(422);
  });

  test("only one of two concurrent buyers gets the product", async () => {
    const { product, buyer, addressId } = await setup();
    const second = await registerUser(harness, { name: "Citra Pembeli" });
    const secondAddress = await addAddress(second.client);
    const [first, other] = await Promise.all([
      checkout(buyer.client, { product_id: product.id, address_id: addressId }),
      checkout(second.client, { product_id: product.id, address_id: secondAddress }),
    ]);
    const statuses = [first.status, other.status].sort();
    expect(statuses).toEqual([201, 409]);
    const loser = first.status === 409 ? first : other;
    expect(["PRODUCT_RESERVED", "PRODUCT_NOT_AVAILABLE"]).toContain(loser.body.error.code);
    const [count] = await harness.sql<Array<{ total: number }>>`
      select count(*)::int as total from orders where product_id = ${product.id}
    `;
    expect(count?.total).toBe(1);
  });

  test("cancels the order and releases the product when Snap fails", async () => {
    const { product, buyer, addressId } = await setup();
    gateway.failSnap = true;
    const response = await checkout(buyer.client, { product_id: product.id, address_id: addressId });
    expect(response.status).toBe(502);
    expect(response.body.error.code).toBe("PAYMENT_PROVIDER_ERROR");
    expect(await productStatus(product.id)).toBe("active");
    const [order] = await harness.sql<Array<{ status: string; cancel_reason: string }>>`
      select status, cancel_reason from orders where product_id = ${product.id}
    `;
    expect(order).toEqual({ status: "cancelled", cancel_reason: "payment_failed" });
  });

  test("uses the accepted offer price and marks the offer used after payment", async () => {
    const { seller, product, buyer, addressId } = await setup();
    const offer = await buyer.client.post<DataBody<{ offer: { id: string } }>>(
      `/api/v1/products/${product.id}/offers`,
      { amount: 180_000 },
    );
    expect(offer.status).toBe(201);
    const offerId = offer.body.data.offer.id;
    expect((await seller.client.post(`/api/v1/offers/${offerId}/respond`, { action: "accept" })).status).toBe(
      200,
    );

    const preview = await buyer.client.get<DataBody<{ item_price: number; total_amount: number }>>(
      `/api/v1/orders/checkout-preview?product_id=${product.id}&offer_id=${offerId}`,
    );
    expect(preview.body.data).toMatchObject({ item_price: 180_000, total_amount: 200_000 });

    const created = await checkout(buyer.client, {
      product_id: product.id,
      address_id: addressId,
      offer_id: offerId,
    });
    expect(created.status).toBe(201);
    expect(created.body.data.order.item_price).toBe(180_000);
    await payOrder(created.body.data.order.order_number, 200_000);
    const [row] = await harness.sql<
      Array<{ status: string }>
    >`select status from price_offers where id = ${offerId}`;
    expect(row?.status).toBe("used");
  });

  test("keeps the strike price in the snapshot and shows the seller avatar field", async () => {
    const { product, buyer, addressId } = await setup({ original_price: 250_000 });
    const preview = await buyer.client.get<DataBody<{ product: { compare_price: number | null } }>>(
      `/api/v1/orders/checkout-preview?product_id=${product.id}`,
    );
    expect(preview.body.data.product.compare_price).toBe(250_000);
    const created = await checkout(buyer.client, { product_id: product.id, address_id: addressId });
    expect(created.status).toBe(201);
    const detail = await buyer.client.get<
      DataBody<{ product: { compare_price: number | null }; seller: { avatar_url: string | null } }>
    >(`/api/v1/orders/${created.body.data.order.order_number}`);
    expect(detail.body.data.product.compare_price).toBe(250_000);
    expect(detail.body.data.seller.avatar_url).toBeNull();
  });

  test("uses the listing price as the strike price when an offer was accepted", async () => {
    const { seller, product, buyer } = await setup();
    const offer = await buyer.client.post<DataBody<{ offer: { id: string } }>>(
      `/api/v1/products/${product.id}/offers`,
      { amount: 180_000 },
    );
    const offerId = offer.body.data.offer.id;
    await seller.client.post(`/api/v1/offers/${offerId}/respond`, { action: "accept" });
    const preview = await buyer.client.get<DataBody<{ product: { compare_price: number | null } }>>(
      `/api/v1/orders/checkout-preview?product_id=${product.id}&offer_id=${offerId}`,
    );
    expect(preview.body.data.product.compare_price).toBe(200_000);
  });
});

describe("order chat", () => {
  test("the buyer of an order can start a chat after the product is sold, others cannot", async () => {
    const { product, buyer } = await paidOrder();
    expect(await productStatus(product.id)).not.toBe("active");
    const stranger = await registerUser(harness, { name: "Orang Lain" });
    const blocked = await stranger.client.post<ErrorBody>("/api/v1/conversations", {
      product_id: product.id,
    });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe("PRODUCT_NOT_AVAILABLE");
    const allowed = await buyer.client.post<DataBody<{ id: string }>>("/api/v1/conversations", {
      product_id: product.id,
    });
    expect(allowed.status).toBe(200);
    expect(allowed.body.data.id).toBeTruthy();
  });

  test("the seller and buyer open the same conversation from the order, others get 404", async () => {
    const { seller, buyer, order } = await paidOrder();
    const path = "/api/v1/conversations/from-order";
    const fromSeller = await seller.client.post<DataBody<{ id: string }>>(path, {
      order_number: order.order_number,
    });
    expect(fromSeller.status).toBe(200);
    const fromBuyer = await buyer.client.post<DataBody<{ id: string }>>(path, {
      order_number: order.order_number,
    });
    expect(fromBuyer.status).toBe(200);
    expect(fromBuyer.body.data.id).toBe(fromSeller.body.data.id);
    const stranger = await registerUser(harness, { name: "Orang Lain" });
    const denied = await stranger.client.post<ErrorBody>(path, { order_number: order.order_number });
    expect(denied.status).toBe(404);
    const detail = await seller.client.get<DataBody<{ buyer: { avatar_url: string | null } }>>(
      `/api/v1/orders/${order.order_number}`,
    );
    expect(detail.body.data.buyer.avatar_url).toBeNull();
  });
});

describe("payment webhook", () => {
  test("marks the order paid, holds escrow, and ignores duplicates and bad signatures", async () => {
    const { seller, buyer, product, order } = await paidOrder();
    expect(await productStatus(product.id)).toBe("sold");
    expect(await wallet(seller.userId)).toEqual({ pending: 220_000, available: 0, locked: 0 });

    const detail = await buyer.client.get<DataBody<OrderDetail>>(`/api/v1/orders/${order.order_number}`);
    expect(detail.body.data.status).toBe("paid");
    expect(detail.body.data.actions.invoice).toBe(true);
    expect(detail.body.data.events.map((event) => event.to_status)).toEqual(["pending_payment", "paid"]);

    const status = gateway.statuses.get(order.order_number);
    if (!status) throw new Error("missing status");
    const duplicate = await webhook(signedNotification(status));
    expect(duplicate.status).toBe(200);
    expect(((await duplicate.json()) as { data: { result: string } }).data.result).toBe("duplicate");

    const forged = await webhook({
      ...signedNotification(status),
      transaction_status: "cancel",
      signature_key: "x",
    });
    expect(forged.status).toBe(401);
    expect(await wallet(seller.userId)).toEqual({ pending: 220_000, available: 0, locked: 0 });

    const [ledger] = await harness.sql<Array<{ total: number }>>`
      select count(*)::int as total from wallet_ledger_entries where reference_id = ${order.id}
    `;
    expect(ledger?.total).toBe(1);

    const emails = await harness.deliverEmails();
    expect(emails.some((email) => email.subject.startsWith("Pesanan baru"))).toBe(true);
    expect(emails.some((email) => email.subject.startsWith("Pembayaran diterima"))).toBe(true);

    const invoice = await buyer.client.get<DataBody<InvoiceBody>>(
      `/api/v1/orders/${order.order_number}/invoice`,
    );
    expect(invoice.status).toBe(200);
    expect(invoice.body.data).toMatchObject({
      total_amount: 220_000,
      payment_type: "bank_transfer",
      payment_state: "paid",
      pay: null,
    });
    expect(invoice.body.data.paid_at).toBeString();
    expect((await seller.client.get(`/api/v1/orders/${order.order_number}/invoice`)).status).toBe(404);
  });

  test("does not change the order when the amount does not match", async () => {
    const { product, buyer, addressId } = await setup();
    const created = await checkout(buyer.client, { product_id: product.id, address_id: addressId });
    const order = created.body.data.order;
    const status = gateway.setStatus(order.order_number, "settlement", 1_000);
    const response = await webhook(signedNotification(status));
    expect(((await response.json()) as { data: { result: string } }).data.result).toBe("amount_mismatch");
    expect(await productStatus(product.id)).toBe("reserved");
  });

  test("asks Midtrans to retry when the status API fails", async () => {
    const { product, buyer, addressId } = await setup();
    const created = await checkout(buyer.client, { product_id: product.id, address_id: addressId });
    const status = gateway.setStatus(created.body.data.order.order_number, "settlement", 220_000);
    gateway.failStatus = true;
    expect((await webhook(signedNotification(status))).status).toBe(500);
    gateway.failStatus = false;
    const retry = await webhook(signedNotification(status));
    expect(((await retry.json()) as { data: { result: string } }).data.result).toBe("paid");
  });
});

describe("order lifecycle", () => {
  test("seller ships, corrects tracking once, buyer confirms, and funds are released minus fee", async () => {
    const { seller, buyer, order } = await paidOrder();
    const path = `/api/v1/orders/${order.order_number}`;
    expect(
      (await buyer.client.post(`${path}/ship`, { courier_code: "jne", tracking_number: "JNE12345" })).status,
    ).toBe(403);
    const invalid = await seller.client.post<ErrorBody>(`${path}/ship`, {
      courier_code: "jne",
      tracking_number: "AB",
    });
    expect(invalid.status).toBe(422);
    const shipped = await seller.client.post<DataBody<OrderDetail>>(`${path}/ship`, {
      courier_code: "jne",
      tracking_number: "jne12345678",
    });
    expect(shipped.status).toBe(200);
    expect(shipped.body.data.status).toBe("shipped");
    expect(shipped.body.data.tracking_number).toBe("JNE12345678");
    expect(shipped.body.data.actions.edit_tracking).toBe(true);

    const edited = await seller.client.patch<DataBody<OrderDetail>>(`${path}/tracking`, {
      tracking_number: "JNE87654321",
    });
    expect(edited.body.data.tracking_number).toBe("JNE87654321");
    const again = await seller.client.patch<ErrorBody>(`${path}/tracking`, {
      tracking_number: "JNE11111111",
    });
    expect(again.body.error.code).toBe("TRACKING_EDIT_NOT_ALLOWED");

    const confirmed = await buyer.client.post<DataBody<OrderDetail>>(`${path}/confirm`);
    expect(confirmed.body.data.status).toBe("completed");
    expect(await wallet(seller.userId)).toEqual({ pending: 0, available: 210_000, locked: 0 });
    expect((await buyer.client.post<ErrorBody>(`${path}/confirm`)).body.error.code).toBe(
      "INVALID_STATE_TRANSITION",
    );
  });

  test("seller cancellation refunds the buyer and archives the product", async () => {
    const { seller, buyer, product, order } = await paidOrder();
    const path = `/api/v1/orders/${order.order_number}/cancel`;
    const missing = await seller.client.post<ErrorBody>(path, {});
    expect(missing.status).toBe(422);
    const noNote = await seller.client.post<ErrorBody>(path, { reason: "other" });
    expect(noNote.status).toBe(422);
    expect((await buyer.client.post<ErrorBody>(path, {})).body.error.code).toBe("INVALID_STATE_TRANSITION");
    const cancelled = await seller.client.post<DataBody<OrderDetail>>(path, { reason: "item_damaged" });
    expect(cancelled.body.data.status).toBe("cancelled");
    expect(await wallet(seller.userId)).toEqual({ pending: 0, available: 0, locked: 0 });
    expect(await wallet(buyer.userId)).toEqual({ pending: 0, available: 220_000, locked: 0 });
    expect(await productStatus(product.id)).toBe("archived");
    const profile = await buyer.client.get<DataBody<{ cancellations_90d: number }>>(
      `/api/v1/sellers/${seller.username}`,
    );
    expect(profile.body.data.cancellations_90d).toBe(1);
  });

  test("buyer cancels an unpaid order and the product becomes active again", async () => {
    const { product, buyer, addressId } = await setup();
    const created = await checkout(buyer.client, { product_id: product.id, address_id: addressId });
    const orderNumber = created.body.data.order.order_number;
    const invoicePath = `/api/v1/orders/${orderNumber}/invoice`;
    const unpaid = await buyer.client.get<DataBody<InvoiceBody>>(invoicePath);
    expect(unpaid.status).toBe(200);
    expect(unpaid.body.data).toMatchObject({
      status: "pending_payment",
      payment_state: "unpaid",
      paid_at: null,
    });
    expect(unpaid.body.data.pay?.snap_token).toBeString();
    const cancelled = await buyer.client.post<DataBody<OrderDetail>>(
      `/api/v1/orders/${orderNumber}/cancel`,
      {},
    );
    expect(cancelled.body.data.status).toBe("cancelled");
    const voided = await buyer.client.get<DataBody<InvoiceBody>>(invoicePath);
    expect(voided.body.data).toMatchObject({ status: "cancelled", payment_state: "void", pay: null });
    expect(voided.body.data.cancelled_at).toBeString();
    expect(cancelled.body.data.cancel_reason).toBe("buyer_cancelled");
    expect(gateway.cancelled).toEqual([orderNumber]);
    expect(await productStatus(product.id)).toBe("active");
  });

  test("timers expire unpaid orders, refund late payments, cancel late shipments, and auto-complete", async () => {
    setClockForTesting(new Date("2026-12-09T09:00:00+07:00"));
    const { product, buyer, addressId } = await setup();
    const created = await checkout(buyer.client, { product_id: product.id, address_id: addressId });
    const unpaid = created.body.data.order;
    advanceClockForTesting(31 * 60_000);
    await harness.queue.run("order.sweep-timers");
    expect(await productStatus(product.id)).toBe("active");
    const late = await payOrder(unpaid.order_number, 220_000);
    expect(late.data.result).toBe("late_paid");
    expect(await wallet(buyer.userId)).toEqual({ pending: 0, available: 220_000, locked: 0 });

    const shipLate = await paidOrder();
    advanceClockForTesting(3 * DAY + 60_000);
    await harness.queue.run("order.sweep-timers");
    const lateDetail = await shipLate.buyer.client.get<DataBody<OrderDetail>>(
      `/api/v1/orders/${shipLate.order.order_number}`,
    );
    expect(lateDetail.body.data.status).toBe("cancelled");
    expect(lateDetail.body.data.cancel_reason).toBe("ship_deadline_exceeded");
    expect(await wallet(shipLate.buyer.userId)).toEqual({ pending: 0, available: 220_000, locked: 0 });

    const auto = await paidOrder();
    await auto.seller.client.post(`/api/v1/orders/${auto.order.order_number}/ship`, {
      courier_code: "other",
      courier_name: "Kurir Lokal",
      tracking_number: "LOKAL12345",
    });
    advanceClockForTesting(7 * DAY + 60_000);
    await harness.queue.run("order.sweep-timers");
    const autoDetail = await auto.buyer.client.get<DataBody<OrderDetail>>(
      `/api/v1/orders/${auto.order.order_number}`,
    );
    expect(autoDetail.body.data.status).toBe("completed");
    expect(await wallet(auto.seller.userId)).toEqual({ pending: 0, available: 210_000, locked: 0 });
  });

  test("deadline reminders reach the bell as well as the inbox", async () => {
    const { seller, buyer, order } = await paidOrder();
    const [shipReminder] = harness.queue.find("order.ship-deadline-reminder");
    await harness.queue.run("order.ship-deadline-reminder", shipReminder?.data ?? {});
    await seller.client.post(`/api/v1/orders/${order.order_number}/ship`, {
      courier_code: "other",
      courier_name: "Kurir Lokal",
      tracking_number: "LOKAL12345",
    });
    const [autoReminder] = harness.queue.find("order.auto-complete-reminder");
    await harness.queue.run("order.auto-complete-reminder", autoReminder?.data ?? {});
    const rows = await harness.sql<Array<{ user_id: string; title: string }>>`
      select user_id, title from notifications
      where title in ('Segera kirim pesanan', 'Pesanan akan selesai otomatis')
      order by created_at
    `;
    expect(rows.map((row) => ({ user_id: row.user_id, title: row.title }))).toEqual([
      { user_id: seller.userId, title: "Segera kirim pesanan" },
      { user_id: buyer.userId, title: "Pesanan akan selesai otomatis" },
    ]);
  });

  test("lists orders per role", async () => {
    const { seller, buyer, order } = await paidOrder();
    const buying = await buyer.client.get<{ data: Array<{ order_number: string; role: string }> }>(
      "/api/v1/orders?role=buying",
    );
    expect(buying.body.data.map((row) => row.order_number)).toEqual([order.order_number]);
    const selling = await seller.client.get<{ data: Array<{ needs_action: boolean }> }>(
      "/api/v1/orders?role=selling&status=paid",
    );
    expect(selling.body.data[0]?.needs_action).toBe(true);
    expect((await buyer.client.get("/api/v1/orders?role=selling")).status).toBe(200);
    const inProgress = await buyer.client.get<{ data: Array<{ order_number: string }> }>(
      "/api/v1/orders?role=buying&status_group=in_progress",
    );
    expect(inProgress.body.data.map((row) => row.order_number)).toEqual([order.order_number]);
    for (const group of ["completed", "cancelled"]) {
      const other = await buyer.client.get<{ data: unknown[] }>(
        `/api/v1/orders?role=buying&status_group=${group}`,
      );
      expect(other.body.data).toEqual([]);
    }
    const mismatch = await buyer.client.get<{ data: unknown[] }>(
      "/api/v1/orders?role=buying&status_group=completed&status=paid",
    );
    expect(mismatch.body.data).toEqual([]);
    expect((await buyer.client.get("/api/v1/orders?status_group=unknown")).status).toBe(422);
  });
});
