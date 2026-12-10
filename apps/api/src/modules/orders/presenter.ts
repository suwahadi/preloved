import {
  addDays,
  type CourierCode,
  courierLabels,
  disputeStatusLabels,
  type OrderCancelReason,
  orderCancelReasonLabels,
  orderStatusLabels,
  toWibIso,
  toWibIsoOrNull,
} from "@preloved/shared";
import { avatarUrl } from "../../lib/media/urls";
import { thumbnailFor } from "../products/cards";
import { shipDeadline } from "./lifecycle";
import type { OrderViewRow } from "./repository";
import { TRACKING_EDIT_WINDOW_MS } from "./rules";
import type { OrderDetail, OrderSummary } from "./schemas";

type EventRow = {
  fromStatus: OrderViewRow["status"] | null;
  toStatus: OrderViewRow["status"];
  actorType: "buyer" | "seller" | "admin" | "system";
  createdAt: Date;
};

function timeOf(value: string | Date | null): number | null {
  if (value === null) return null;
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

export function viewerRoleOf(row: OrderViewRow, viewerId: string): "buying" | "selling" {
  return row.buyer_id === viewerId ? "buying" : "selling";
}

export function courierLabel(code: string | null, name: string | null): string | null {
  if (!code) return null;
  if (code === "other") return name ?? courierLabels.other;
  return courierLabels[code as CourierCode] ?? code;
}

export function presentSummary(row: OrderViewRow, viewerId: string): OrderSummary {
  const role = viewerRoleOf(row, viewerId);
  const snapshot = row.product_snapshot;
  const needsAction =
    role === "buying" ? row.status === "pending_payment" || row.status === "shipped" : row.status === "paid";
  return {
    id: row.id,
    order_number: row.order_number,
    status: row.status,
    status_label: orderStatusLabels[row.status],
    role,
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
    counterpart:
      role === "buying"
        ? { id: row.seller_id, name: row.seller_name, username: row.seller_username }
        : { id: row.buyer_id, name: row.buyer_name, username: row.buyer_username },
    item_price: Number(row.item_price),
    shipping_cost: Number(row.shipping_cost),
    total_amount: Number(row.total_amount),
    needs_action: needsAction,
    created_at: toWibIso(row.created_at),
    updated_at: toWibIso(row.updated_at),
  };
}

export function presentDetail(
  row: OrderViewRow,
  viewerId: string,
  events: EventRow[],
  context: { shipDeadlineDays: number; reviewWindowDays: number; at: Date },
): OrderDetail {
  const reviewDeadline = row.completed_at
    ? addDays(new Date(row.completed_at), context.reviewWindowDays)
    : null;
  const summary = presentSummary(row, viewerId);
  const isBuyer = summary.role === "buying";
  const isSeller = !isBuyer;
  const at = context.at.getTime();
  const shippedAt = timeOf(row.shipped_at);
  const paymentExpiresAt = timeOf(row.payment_expires_at) ?? 0;
  const paidAt = row.paid_at ? new Date(row.paid_at) : null;
  const origin = row.origin_city_snapshot;
  const showAddress = isBuyer || row.paid_at !== null;
  const cancelReason = row.cancel_reason as OrderCancelReason | null;
  return {
    ...summary,
    buyer: {
      id: row.buyer_id,
      name: row.buyer_name,
      username: row.buyer_username,
      avatar_url: avatarUrl(row.buyer_id, row.buyer_avatar_media_id),
    },
    seller: {
      id: row.seller_id,
      name: row.seller_name,
      username: row.seller_username,
      avatar_url: avatarUrl(row.seller_id, row.seller_avatar_media_id),
    },
    offer_id: row.offer_id,
    shipping_address: showAddress ? row.shipping_address_snapshot : null,
    origin_city: origin.city_name,
    platform_fee_amount: isSeller ? Number(row.platform_fee_amount) : null,
    seller_net_amount: isSeller ? Number(row.seller_net_amount) : null,
    courier_code: (row.courier_code as CourierCode | null) ?? null,
    courier_label: courierLabel(row.courier_code, row.courier_name),
    tracking_number: row.tracking_number,
    cancel_reason: row.cancel_reason,
    cancel_reason_label: cancelReason ? (orderCancelReasonLabels[cancelReason] ?? cancelReason) : null,
    cancel_note: row.cancel_note,
    payment_expires_at: toWibIso(row.payment_expires_at),
    paid_at: toWibIsoOrNull(row.paid_at),
    shipped_at: toWibIsoOrNull(row.shipped_at),
    completed_at: toWibIsoOrNull(row.completed_at),
    cancelled_at: toWibIsoOrNull(row.cancelled_at),
    ship_deadline_at:
      paidAt && row.status === "paid" ? toWibIso(shipDeadline(paidAt, context.shipDeadlineDays)) : null,
    auto_complete_at: row.status === "shipped" ? toWibIsoOrNull(row.auto_complete_at) : null,
    payment:
      isBuyer && row.status === "pending_payment"
        ? {
            snap_token: row.snap_token,
            redirect_url: row.snap_redirect_url,
            payment_type: row.payment_type,
            transaction_status: row.transaction_status,
          }
        : isBuyer && row.payment_type
          ? {
              snap_token: null,
              redirect_url: null,
              payment_type: row.payment_type,
              transaction_status: row.transaction_status,
            }
          : null,
    actions: {
      pay: isBuyer && row.status === "pending_payment" && paymentExpiresAt > at && row.snap_token !== null,
      cancel: (isBuyer && row.status === "pending_payment") || (isSeller && row.status === "paid"),
      ship: isSeller && row.status === "paid",
      edit_tracking:
        isSeller &&
        row.status === "shipped" &&
        row.tracking_edited_at === null &&
        shippedAt !== null &&
        at - shippedAt <= TRACKING_EDIT_WINDOW_MS,
      confirm: isBuyer && row.status === "shipped",
      invoice: isBuyer && row.paid_at !== null && row.status !== "late_paid",
      dispute:
        isBuyer &&
        row.status === "shipped" &&
        row.dispute_id === null &&
        (timeOf(row.auto_complete_at) ?? Number.POSITIVE_INFINITY) > at,
      review:
        isBuyer &&
        row.status === "completed" &&
        row.review_rating === null &&
        reviewDeadline !== null &&
        reviewDeadline.getTime() > at,
    },
    refunded_at: toWibIsoOrNull(row.refunded_at),
    dispute:
      row.dispute_id && row.dispute_status
        ? {
            id: row.dispute_id,
            status: row.dispute_status,
            status_label: disputeStatusLabels[row.dispute_status],
            refund_amount: row.dispute_refund_amount === null ? null : Number(row.dispute_refund_amount),
          }
        : null,
    review:
      row.review_rating !== null && row.review_status && row.review_created_at
        ? {
            rating: row.review_rating,
            comment: row.review_comment,
            status: row.review_status,
            created_at: toWibIso(row.review_created_at),
          }
        : null,
    review_deadline_at: reviewDeadline && row.status === "completed" ? toWibIso(reviewDeadline) : null,
    events: events.map((event) => ({
      from_status: event.fromStatus,
      to_status: event.toStatus,
      label: orderStatusLabels[event.toStatus],
      actor_type: event.actorType,
      created_at: toWibIso(event.createdAt),
    })),
  };
}
