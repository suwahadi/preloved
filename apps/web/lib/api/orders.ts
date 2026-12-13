import "server-only";
import type { OrderStatusGroup } from "@preloved/shared";
import { loadPageWindow } from "../listing-window";
import { isApiError, unwrap } from "./errors";
import type { CheckoutPreview, Invoice, OrderDetail, OrderRole, OrdersPage } from "./order-types";
import { sessionApi } from "./server";

export async function loadOrders(
  role: OrderRole,
  group: OrderStatusGroup | null,
  page: number,
): Promise<OrdersPage> {
  const client = await sessionApi();
  return unwrap(
    client.orders.$get({
      query: { role, page: String(page), ...(group ? { status_group: group } : {}) },
    }),
  );
}

export async function loadOrderWindow(
  role: OrderRole,
  group: OrderStatusGroup | null,
  page: number,
): Promise<{ page: OrdersPage; firstPage: number }> {
  const outcome = await loadPageWindow(page, async (target) => ({
    result: await loadOrders(role, group, target),
  }));
  if ("error" in outcome) throw new Error(outcome.error);
  return { page: outcome.result, firstPage: outcome.firstPage };
}

export async function loadOrder(orderNumber: string): Promise<OrderDetail | null> {
  try {
    const client = await sessionApi();
    return (await unwrap(client.orders[":orderNumber"].$get({ param: { orderNumber } }))).data;
  } catch (error) {
    if (isApiError(error) && (error.status === 404 || error.status === 422)) return null;
    throw error;
  }
}

export async function loadInvoice(orderNumber: string): Promise<Invoice | null> {
  try {
    const client = await sessionApi();
    return (await unwrap(client.orders[":orderNumber"].invoice.$get({ param: { orderNumber } }))).data;
  } catch (error) {
    if (isApiError(error) && [404, 409, 422].includes(error.status)) return null;
    throw error;
  }
}

export type PreviewOutcome = { preview: CheckoutPreview; error: null } | { preview: null; error: string };

export async function loadCheckoutPreview(
  productId: string,
  offerId: string | null,
): Promise<PreviewOutcome> {
  try {
    const client = await sessionApi();
    const query: { product_id: string; offer_id?: string } = { product_id: productId };
    if (offerId) query.offer_id = offerId;
    const preview = (await unwrap(client.orders["checkout-preview"].$get({ query }))).data;
    return { preview, error: null };
  } catch (error) {
    if (isApiError(error) && error.status !== 401) return { preview: null, error: error.message };
    throw error;
  }
}
