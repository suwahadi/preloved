import {
  type DisputeReason,
  type DisputeResolution,
  type DisputeSenderRole,
  type DisputeStatus,
  disputeReasonLabels,
  disputeResolutionLabels,
  disputeStatusLabels,
  type OrderStatus,
  orderStatusLabels,
  toWibIso,
  toWibIsoOrNull,
} from "@preloved/shared";
import { presentAttachment } from "../chat/presenter";
import { courierLabel } from "../orders/presenter";
import type { DisputeAttachmentRow, DisputeMessageRow, DisputeViewRow } from "./repository";
import type { AdminDisputeSummary, DisputeDetail } from "./schemas";

export const OPEN_DISPUTE_STATUSES: readonly DisputeStatus[] = [
  "open",
  "awaiting_seller_response",
  "under_review",
];
export const RESOLVABLE_STATUSES: readonly DisputeStatus[] = [...OPEN_DISPUTE_STATUSES, "awaiting_return"];
export const CLOSED_STATUSES: readonly DisputeStatus[] = ["resolved", "withdrawn"];

export function disputeRoleOf(
  row: DisputeViewRow,
  userId: string,
  isAdmin: boolean,
): DisputeSenderRole | null {
  if (row.buyer_id === userId) return "buyer";
  if (row.seller_id === userId) return "seller";
  return isAdmin ? "admin" : null;
}

export function disputePath(id: string): string {
  return `/disputes/${id}`;
}

function party(id: string, name: string, username: string | null) {
  return { id, name, username };
}

export function presentAdminSummary(row: DisputeViewRow): AdminDisputeSummary {
  return {
    id: row.id,
    order_number: row.order_number,
    product_title: row.product_title,
    total_amount: Number(row.total_amount),
    reason: row.reason as DisputeReason,
    reason_label: disputeReasonLabels[row.reason as DisputeReason],
    status: row.status,
    status_label: disputeStatusLabels[row.status],
    buyer: party(row.buyer_id, row.buyer_name, row.buyer_username),
    seller: party(row.seller_id, row.seller_name, row.seller_username),
    seller_response_due_at: toWibIso(row.seller_response_due_at),
    seller_responded_at: toWibIsoOrNull(row.seller_responded_at),
    created_at: toWibIso(row.created_at),
  };
}

export function presentDispute(
  row: DisputeViewRow,
  role: DisputeSenderRole,
  messages: DisputeMessageRow[],
  attachments: DisputeAttachmentRow[],
): DisputeDetail {
  const status = row.status;
  const resolution = row.resolution as DisputeResolution | null;
  const awaitingReturn = status === "awaiting_return";
  const hasReturn = resolution === "refund_after_return";
  return {
    id: row.id,
    viewer_role: role,
    order: {
      id: row.order_id,
      order_number: row.order_number,
      status: row.order_status as OrderStatus,
      status_label: orderStatusLabels[row.order_status as OrderStatus],
      product_title: row.product_title,
      item_price: Number(row.item_price),
      shipping_cost: Number(row.shipping_cost),
      total_amount: Number(row.total_amount),
      tracking_number: row.tracking_number,
      courier_label: courierLabel(row.courier_code, row.courier_name),
    },
    buyer: party(row.buyer_id, row.buyer_name, row.buyer_username),
    seller: party(row.seller_id, row.seller_name, row.seller_username),
    reason: row.reason as DisputeReason,
    reason_label: disputeReasonLabels[row.reason as DisputeReason],
    description: row.description,
    status,
    status_label: disputeStatusLabels[status],
    seller_response_due_at: toWibIso(row.seller_response_due_at),
    seller_responded_at: toWibIsoOrNull(row.seller_responded_at),
    resolution,
    resolution_label: resolution ? disputeResolutionLabels[resolution] : null,
    refund_amount: row.refund_amount === null ? null : Number(row.refund_amount),
    resolution_note: row.resolution_note,
    resolved_at: toWibIsoOrNull(row.resolved_at),
    return_shipment: hasReturn
      ? {
          courier_label: courierLabel(row.return_courier_code, row.return_courier_name),
          tracking_number: row.return_tracking_number,
          ship_due_at: toWibIsoOrNull(row.return_ship_due_at),
          shipped_at: toWibIsoOrNull(row.return_shipped_at),
          confirm_due_at: toWibIsoOrNull(row.return_confirm_due_at),
          received_at: toWibIsoOrNull(row.return_received_at),
        }
      : null,
    messages: messages.map((message) => ({
      id: message.id,
      sender_role: message.senderRole,
      sender_name: message.senderName,
      body: message.body,
      attachments: attachments
        .filter((attachment) => attachment.messageId === message.id)
        .map((attachment) => presentAttachment(attachment)),
      created_at: toWibIso(message.createdAt),
    })),
    actions: {
      message: !CLOSED_STATUSES.includes(status),
      withdraw: role === "buyer" && OPEN_DISPUTE_STATUSES.includes(status),
      return_shipment: role === "buyer" && awaitingReturn && row.return_shipped_at === null,
      return_received:
        role === "seller" &&
        awaitingReturn &&
        row.return_shipped_at !== null &&
        row.return_received_at === null,
      resolve: role === "admin" && RESOLVABLE_STATUSES.includes(status),
    },
    created_at: toWibIso(row.created_at),
  };
}
