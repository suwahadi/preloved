import { adminOrderStatusLabels, toWibIso } from "@preloved/shared";
import { notFound } from "../../lib/errors";
import { offsetMeta } from "../../lib/openapi";
import { now } from "../../lib/time/clock";
import { thumbnailFor } from "../products/cards";
import { getSettings } from "../settings/service";
import { presentDetail } from "./presenter";
import * as repository from "./repository";
import type { AdminOrderDetail, AdminOrderSummary, AdminOrdersQuery } from "./schemas";

function presentAdminSummary(row: repository.OrderViewRow): AdminOrderSummary {
  const snapshot = row.product_snapshot;
  return {
    id: row.id,
    order_number: row.order_number,
    status: row.status,
    status_label: adminOrderStatusLabels[row.status],
    product: {
      id: row.product_id,
      title: snapshot.title,
      slug: snapshot.slug,
      condition: snapshot.condition,
      size: snapshot.size,
      brand: snapshot.brand,
      category: snapshot.category,
      compare_price: snapshot.compare_price ?? null,
      thumbnail: thumbnailFor(row.image_key_prefix, row.image_width, row.image_height),
    },
    buyer: { id: row.buyer_id, name: row.buyer_name, username: row.buyer_username, email: row.buyer_email },
    seller: {
      id: row.seller_id,
      name: row.seller_name,
      username: row.seller_username,
      email: row.seller_email,
    },
    item_price: Number(row.item_price),
    shipping_cost: Number(row.shipping_cost),
    total_amount: Number(row.total_amount),
    platform_fee_amount: Number(row.platform_fee_amount),
    dispute_status: row.dispute_status,
    created_at: toWibIso(row.created_at),
    updated_at: toWibIso(row.updated_at),
  };
}

export async function listAdminOrders(query: AdminOrdersQuery) {
  const { rows, total } = await repository.listAdminOrderViews(query);
  return { data: rows.map(presentAdminSummary), meta: offsetMeta(query.page, query.limit, total) };
}

export async function getAdminOrder(orderNumber: string): Promise<AdminOrderDetail> {
  const row = await repository.findOrderView(orderNumber.toUpperCase());
  if (!row) throw notFound();
  const [events, settings, ledger] = await Promise.all([
    repository.listEvents(row.id),
    getSettings(),
    repository.listOrderLedger(row.id),
  ]);
  const detail = presentDetail(row, row.seller_id, events, {
    shipDeadlineDays: settings.ship_deadline_days,
    reviewWindowDays: settings.review_window_days,
    at: now(),
  });
  const summary = presentAdminSummary(row);
  return {
    ...detail,
    buyer: { ...summary.buyer, avatar_url: detail.buyer.avatar_url },
    seller: { ...summary.seller, avatar_url: detail.seller.avatar_url },
    shipping_address: row.shipping_address_snapshot,
    payment: null,
    payment_info:
      row.payment_type || row.transaction_status
        ? { payment_type: row.payment_type, transaction_status: row.transaction_status }
        : null,
    actions: {
      pay: false,
      cancel: false,
      ship: false,
      edit_tracking: false,
      confirm: false,
      invoice: false,
      dispute: false,
      review: false,
    },
    ledger: ledger.map((entry) => ({
      id: entry.id,
      user_id: entry.user_id,
      user_name: entry.user_name,
      bucket: entry.bucket,
      direction: entry.direction,
      amount: Number(entry.amount),
      balance_after: Number(entry.balance_after),
      entry_type: entry.entry_type,
      description: entry.description,
      created_at: toWibIso(entry.created_at),
    })),
  };
}
