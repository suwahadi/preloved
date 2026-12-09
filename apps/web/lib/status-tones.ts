import type {
  BrandStatus,
  DisputeStatus,
  OfferStatus,
  OrderStatus,
  ProductStatus,
  ReconciliationStatus,
  ReportStatus,
  ReviewStatus,
  UserStatus,
  WithdrawalStatus,
} from "@preloved/shared";

export const statusTones = ["warning", "info", "success", "danger", "neutral"] as const;
export type StatusTone = (typeof statusTones)[number];

export const orderTone: Record<OrderStatus, StatusTone> = {
  pending_payment: "warning",
  paid: "info",
  shipped: "info",
  disputed: "danger",
  completed: "success",
  expired: "neutral",
  cancelled: "neutral",
  late_paid: "neutral",
  refunded: "neutral",
  partially_refunded: "neutral",
};

export const withdrawalTone: Record<WithdrawalStatus, StatusTone> = {
  requested: "warning",
  processing: "info",
  completed: "success",
  rejected: "danger",
};

export const offerTone: Record<OfferStatus, StatusTone> = {
  pending: "warning",
  accepted: "success",
  rejected: "danger",
  countered: "neutral",
  expired: "neutral",
  used: "neutral",
};

export const productTone: Record<ProductStatus, StatusTone> = {
  draft: "neutral",
  pending_review: "warning",
  active: "success",
  reserved: "info",
  sold: "neutral",
  archived: "neutral",
  rejected: "danger",
};

export const disputeTone: Record<DisputeStatus, StatusTone> = {
  open: "warning",
  awaiting_seller_response: "warning",
  under_review: "info",
  awaiting_return: "info",
  resolved: "success",
  withdrawn: "neutral",
};

export const reportTone: Record<ReportStatus, StatusTone> = {
  open: "warning",
  actioned: "success",
  dismissed: "neutral",
};

export const brandTone: Record<BrandStatus, StatusTone> = {
  pending: "warning",
  active: "success",
  merged: "neutral",
};

export const reviewTone: Record<ReviewStatus, StatusTone> = {
  visible: "success",
  hidden: "danger",
};

export const userTone: Record<UserStatus, StatusTone> = {
  active: "success",
  suspended: "danger",
  deleted: "neutral",
};

export const reconciliationTone: Record<ReconciliationStatus, StatusTone> = {
  ok: "success",
  mismatch: "danger",
  error: "danger",
};

export function activeTone(active: boolean): StatusTone {
  return active ? "success" : "neutral";
}
