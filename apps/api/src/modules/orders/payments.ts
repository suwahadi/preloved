import { addHours, addMinutes } from "@preloved/shared";
import { and, eq, gt, lte, sql } from "drizzle-orm";
import { db } from "../../db/client";
import { orders, paymentNotifications, payments } from "../../db/schema";
import { logger } from "../../lib/logger";
import {
  midtransServerKey,
  type PaymentStatus,
  parseGrossAmount,
  paymentGateway,
  verifyNotificationSignature,
} from "../../lib/payments/midtrans";
import { now } from "../../lib/time/clock";
import { recordInvalidWebhook } from "../notifications/system-alerts";
import {
  adminAlertEffect,
  type Effect,
  effectTransaction,
  expireUnpaid,
  markLatePaid,
  markPaid,
  runEffects,
} from "./lifecycle";
import * as repository from "./repository";
import { FAILED_PAYMENT_STATUSES, isPaidStatus, REVERSAL_PAYMENT_STATUSES } from "./rules";

export type PaymentOutcome =
  | "paid"
  | "late_paid"
  | "duplicate"
  | "pending_updated"
  | "expired"
  | "ignored"
  | "challenge"
  | "reversal_alert"
  | "amount_mismatch"
  | "order_not_found";

export function parseSettlementTime(value: string | null): Date | null {
  if (!value) return null;
  const match = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/.exec(value.trim());
  if (!match) return null;
  const parsed = new Date(`${match[1]}T${match[2]}+07:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export async function applyPaymentStatus(status: PaymentStatus): Promise<PaymentOutcome> {
  const effects: Effect[] = [];
  const outcome = await effectTransaction(effects, async (tx): Promise<PaymentOutcome> => {
    const order = await repository.lockOrderByNumber(tx, status.orderNumber);
    if (!order) return "order_not_found";
    const at = now();
    const previous = await repository.findPayment(order.id, tx);
    await tx
      .update(payments)
      .set({
        transactionStatus: status.transactionStatus,
        fraudStatus: status.fraudStatus,
        paymentType: status.paymentType,
        providerTransactionId: status.transactionId,
        updatedAt: at,
      })
      .where(eq(payments.orderId, order.id));

    if (REVERSAL_PAYMENT_STATUSES.has(status.transactionStatus)) {
      if (previous?.transactionStatus === status.transactionStatus) return "reversal_alert";
      effects.push(
        adminAlertEffect(
          "Status pembayaran perlu ditinjau",
          `Midtrans melaporkan status ${status.transactionStatus} untuk pesanan ${order.orderNumber}.`,
          order.orderNumber,
        ),
      );
      return "reversal_alert";
    }

    const paid = isPaidStatus(status.transactionStatus, status.fraudStatus);
    if (paid) {
      const gross = parseGrossAmount(status.grossAmount);
      if (gross !== order.totalAmount) {
        effects.push(
          adminAlertEffect(
            "Nominal pembayaran tidak cocok",
            `Pesanan ${order.orderNumber}: Midtrans ${status.grossAmount}, tagihan ${order.totalAmount}. Status pesanan tidak diubah.`,
            order.orderNumber,
          ),
        );
        return "amount_mismatch";
      }
      const paidAt = parseSettlementTime(status.settlementTime) ?? at;
      if (order.status === "pending_payment") {
        const result = await markPaid(tx, order, paidAt, status.paymentType);
        effects.push(...result.effects);
        return "paid";
      }
      if (order.status === "expired" || order.status === "cancelled") {
        if (order.paidAt) return "duplicate";
        const result = await markLatePaid(tx, order, paidAt);
        effects.push(...result.effects);
        return "late_paid";
      }
      return "duplicate";
    }

    if (status.transactionStatus === "capture" && status.fraudStatus === "challenge") {
      if (order.status === "pending_payment" && previous?.fraudStatus !== "challenge") {
        effects.push(
          adminAlertEffect(
            "Pembayaran ditahan pemeriksaan fraud",
            `Pesanan ${order.orderNumber} berstatus challenge di Midtrans. Tinjau di dashboard Midtrans.`,
            order.orderNumber,
          ),
        );
      }
      return "challenge";
    }

    if (status.transactionStatus === "pending") return "pending_updated";

    if (FAILED_PAYMENT_STATUSES.has(status.transactionStatus) && order.status === "pending_payment") {
      const result = await expireUnpaid(tx, order, { payment_status: status.transactionStatus });
      effects.push(...result.effects);
      return "expired";
    }
    return "ignored";
  });
  await runEffects(effects);
  return outcome;
}

function asString(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

export type WebhookOutcome = { status: 200 | 401 | 500; result: string };

export async function handleMidtransNotification(payload: Record<string, unknown>): Promise<WebhookOutcome> {
  const signatureValid = verifyNotificationSignature(payload, midtransServerKey());
  const transactionId = asString(payload.transaction_id)?.slice(0, 100) ?? null;
  const transactionStatus = asString(payload.transaction_status)?.slice(0, 40) ?? null;
  const orderNumber = asString(payload.order_id)?.slice(0, 50) ?? null;
  const [inserted] = await db
    .insert(paymentNotifications)
    .values({
      providerOrderId: orderNumber,
      transactionId,
      transactionStatus,
      statusCode: asString(payload.status_code)?.slice(0, 10) ?? null,
      grossAmount: asString(payload.gross_amount)?.slice(0, 40) ?? null,
      signatureValid,
      rawPayload: payload,
      receivedAt: now(),
    })
    .onConflictDoNothing()
    .returning({ id: paymentNotifications.id });

  let notificationId = inserted?.id;
  if (!notificationId) {
    const [existing] = await db
      .select({ id: paymentNotifications.id, processedAt: paymentNotifications.processedAt })
      .from(paymentNotifications)
      .where(
        and(
          eq(paymentNotifications.transactionId, transactionId ?? ""),
          eq(paymentNotifications.transactionStatus, transactionStatus ?? ""),
        ),
      )
      .limit(1);
    if (existing?.processedAt) return { status: 200, result: "duplicate" };
    if (!existing) return { status: 500, result: "storage_error" };
    if (!signatureValid) {
      await recordInvalidWebhook();
      return { status: 401, result: "invalid_signature" };
    }
    notificationId = existing.id;
  }

  const finish = async (result: string, verified: boolean) => {
    await db
      .update(paymentNotifications)
      .set({ processedAt: now(), processingResult: result, verifiedByStatusApi: verified })
      .where(eq(paymentNotifications.id, notificationId));
  };

  if (!signatureValid) {
    logger.warn("midtrans_signature_invalid", { order_number: orderNumber });
    await finish("invalid_signature", false);
    await recordInvalidWebhook();
    return { status: 401, result: "invalid_signature" };
  }
  if (!orderNumber) {
    await finish("invalid_payload", false);
    return { status: 200, result: "invalid_payload" };
  }

  let status: PaymentStatus | null;
  try {
    status = await paymentGateway().getStatus(orderNumber);
  } catch (error) {
    logger.error("midtrans_status_failed", {
      order_number: orderNumber,
      error: error instanceof Error ? error.message : String(error),
    });
    await db
      .update(paymentNotifications)
      .set({ processingResult: "status_api_error" })
      .where(eq(paymentNotifications.id, notificationId));
    return { status: 500, result: "status_api_error" };
  }
  if (!status) {
    await finish("status_not_found", true);
    return { status: 200, result: "status_not_found" };
  }
  try {
    const outcome = await applyPaymentStatus(status);
    await finish(outcome, true);
    return { status: 200, result: outcome };
  } catch (error) {
    logger.error("midtrans_processing_failed", {
      order_number: orderNumber,
      error: error instanceof Error ? error.message : String(error),
    });
    await db
      .update(paymentNotifications)
      .set({ processingResult: "processing_error", verifiedByStatusApi: true })
      .where(eq(paymentNotifications.id, notificationId));
    return { status: 500, result: "processing_error" };
  }
}

export async function refreshPaymentStatus(orderNumber: string): Promise<PaymentOutcome | null> {
  const status = await paymentGateway().getStatus(orderNumber);
  if (!status) return null;
  return applyPaymentStatus(status);
}

export async function reconcilePendingPayments(): Promise<number> {
  const at = now();
  const rows = await db
    .select({ orderNumber: orders.orderNumber })
    .from(orders)
    .where(
      and(
        eq(orders.status, "pending_payment"),
        lte(orders.paymentExpiresAt, addMinutes(at, 10)),
        gt(orders.paymentExpiresAt, addHours(at, -24)),
      ),
    )
    .orderBy(sql`${orders.paymentExpiresAt} asc`)
    .limit(200);
  let processed = 0;
  for (const row of rows) {
    try {
      if (await refreshPaymentStatus(row.orderNumber)) processed += 1;
    } catch (error) {
      logger.error("payment_reconcile_failed", {
        order_number: row.orderNumber,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return processed;
}

export async function expireOrderPayment(orderId: string): Promise<boolean> {
  const order = await repository.findOrderById(orderId);
  if (order?.status !== "pending_payment") return false;
  if (order.paymentExpiresAt.getTime() > now().getTime()) return false;
  const outcome = await refreshPaymentStatus(order.orderNumber);
  if (
    outcome === "paid" ||
    outcome === "expired" ||
    outcome === "amount_mismatch" ||
    outcome === "challenge"
  ) {
    return outcome === "expired";
  }
  const effects: Effect[] = [];
  const expired = await effectTransaction(effects, async (tx) => {
    const locked = await repository.lockOrderById(tx, orderId);
    if (locked?.status !== "pending_payment") return false;
    const result = await expireUnpaid(tx, locked, { reason: "payment_timeout" });
    effects.push(...result.effects);
    return true;
  });
  await runEffects(effects);
  return expired;
}
