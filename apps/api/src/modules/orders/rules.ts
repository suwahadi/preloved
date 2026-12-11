import { type OrderStatus, wibDateParts } from "@preloved/shared";
import { AppError } from "../../lib/errors";

export const invoicePaymentStates = ["paid", "unpaid", "void"] as const;
export type InvoicePaymentState = (typeof invoicePaymentStates)[number];

const invoicePaymentStateByStatus: Record<OrderStatus, InvoicePaymentState> = {
  pending_payment: "unpaid",
  expired: "void",
  late_paid: "void",
  cancelled: "void",
  paid: "paid",
  shipped: "paid",
  disputed: "paid",
  completed: "paid",
  refunded: "paid",
  partially_refunded: "paid",
};

export function invoicePaymentState(status: OrderStatus): InvoicePaymentState {
  return invoicePaymentStateByStatus[status];
}

export type FeeSettings = {
  percent: number;
  flatIdr: number;
  maxIdr: number | null;
};

export function percentToBasisPoints(percent: number | string): number {
  return Math.round(Number(percent) * 100);
}

export function calculatePlatformFee(itemPrice: number, settings: FeeSettings): number {
  const basis = Math.max(0, itemPrice);
  const basisPoints = percentToBasisPoints(settings.percent);
  const percentPart = Math.floor((basis * basisPoints + 5_000) / 10_000);
  const fee = percentPart + settings.flatIdr;
  return settings.maxIdr === null ? fee : Math.min(fee, settings.maxIdr);
}

const transitions: Record<OrderStatus, readonly OrderStatus[]> = {
  pending_payment: ["paid", "expired", "cancelled"],
  expired: ["late_paid"],
  cancelled: ["late_paid"],
  late_paid: [],
  paid: ["shipped", "cancelled"],
  shipped: ["completed", "disputed"],
  disputed: ["shipped", "completed", "refunded", "partially_refunded"],
  completed: [],
  refunded: [],
  partially_refunded: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return transitions[from].includes(to);
}

export function assertTransition(from: OrderStatus, to: OrderStatus): void {
  if (!canTransition(from, to)) throw new AppError("INVALID_STATE_TRANSITION", 409);
}

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function generateOrderNumber(
  at: Date,
  random: Uint8Array = crypto.getRandomValues(new Uint8Array(6)),
): string {
  const { year, month, day } = wibDateParts(at);
  const date = `${String(year % 100).padStart(2, "0")}${String(month).padStart(2, "0")}${String(day).padStart(2, "0")}`;
  const suffix = Array.from(random.slice(0, 6), (byte) => BASE32[byte % 32]).join("");
  return `ORD-${date}-${suffix}`;
}

export const ORDER_NUMBER_PATTERN = /^ORD-\d{6}-[A-Z2-7]{6}$/;

export const TRACKING_NUMBER_PATTERN = /^[A-Za-z0-9]{5,40}$/;

export const TRACKING_EDIT_WINDOW_MS = 24 * 60 * 60_000;

export function isPaidStatus(transactionStatus: string, fraudStatus: string | null): boolean {
  if (transactionStatus === "settlement") return true;
  return transactionStatus === "capture" && fraudStatus === "accept";
}

export const FAILED_PAYMENT_STATUSES = new Set(["deny", "cancel", "expire", "failure"]);

export const REVERSAL_PAYMENT_STATUSES = new Set(["refund", "partial_refund", "chargeback"]);

export const ESCROW_STATUSES: readonly OrderStatus[] = ["paid", "shipped", "disputed"];
