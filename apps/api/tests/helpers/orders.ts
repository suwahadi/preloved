import { expect } from "bun:test";
import { makeSeller, masterIds, publishedListing } from "./catalog";
import { type DataBody, type ErrorBody, registerUser, type TestClient } from "./client";
import type { Harness } from "./harness";
import { type FakePaymentGateway, signedNotification } from "./payments";

export type OrderView = {
  id: string;
  order_number: string;
  status: string;
  item_price: number;
  shipping_cost: number;
  total_amount: number;
  platform_fee_amount: number | null;
  seller_net_amount: number | null;
  actions: Record<string, boolean>;
};

export type Party = { client: TestClient; userId: string };

export type OrderContext = {
  seller: Party & { username: string };
  buyer: Party;
  product: { id: string };
  order: OrderView;
};

export async function addAddress(client: TestClient): Promise<string> {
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

export async function walletOf(harness: Harness, userId: string) {
  const [row] = await harness.sql<
    Array<{ pending_balance: string; available_balance: string; locked_balance: string }>
  >`select pending_balance, available_balance, locked_balance from wallets where user_id = ${userId}`;
  return {
    pending: Number(row?.pending_balance ?? 0),
    available: Number(row?.available_balance ?? 0),
    locked: Number(row?.locked_balance ?? 0),
  };
}

export async function paidOrder(
  harness: Harness,
  gateway: FakePaymentGateway,
  options: { price?: number; shipping?: number; buyer?: Party } = {},
): Promise<OrderContext> {
  const ids = await masterIds(harness);
  const seller = await makeSeller(harness);
  const product = await publishedListing(seller.client, ids, {
    price: options.price ?? 200_000,
    original_price: null,
    shipping_cost: options.shipping ?? 20_000,
  });
  const buyer = options.buyer ?? (await registerUser(harness, { name: "Budi Pembeli" }));
  const addressId = await addAddress(buyer.client);
  const created = await buyer.client.post<DataBody<{ order: OrderView }> & ErrorBody>(
    "/api/v1/orders/checkout",
    { product_id: product.id, address_id: addressId },
    { headers: { "idempotency-key": `key-${crypto.randomUUID()}` } },
  );
  expect(created.status).toBe(201);
  const order = created.body.data.order;
  const status = gateway.setStatus(order.order_number, "settlement", order.total_amount);
  const response = await harness.app.request("/api/v1/webhooks/midtrans", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(signedNotification(status)),
  });
  expect(response.status).toBe(200);
  return { seller, buyer, product, order };
}

export async function shippedOrder(
  harness: Harness,
  gateway: FakePaymentGateway,
  options: { price?: number; shipping?: number; buyer?: Party } = {},
): Promise<OrderContext> {
  const context = await paidOrder(harness, gateway, options);
  const shipped = await context.seller.client.post<DataBody<OrderView>>(
    `/api/v1/orders/${context.order.order_number}/ship`,
    { courier_code: "jne", tracking_number: `JNE${Date.now()}` },
  );
  expect(shipped.status).toBe(200);
  return { ...context, order: shipped.body.data };
}

export async function completedOrder(
  harness: Harness,
  gateway: FakePaymentGateway,
  options: { price?: number; shipping?: number; buyer?: Party } = {},
): Promise<OrderContext> {
  const context = await shippedOrder(harness, gateway, options);
  const confirmed = await context.buyer.client.post<DataBody<OrderView>>(
    `/api/v1/orders/${context.order.order_number}/confirm`,
  );
  expect(confirmed.status).toBe(200);
  return { ...context, order: confirmed.body.data };
}
