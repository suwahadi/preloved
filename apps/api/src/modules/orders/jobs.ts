import { addDays, formatDateTimeWib } from "@preloved/shared";
import { and, eq, lte, sql } from "drizzle-orm";
import { db } from "../../db/client";
import { orders } from "../../db/schema";
import { appLink } from "../../lib/app-url";
import type { JobPayload } from "../../lib/jobs/queue";
import { logger } from "../../lib/logger";
import { now } from "../../lib/time/clock";
import { getSettings } from "../settings/service";
import {
  cancelPaid,
  completeOrder,
  type Effect,
  effectTransaction,
  emailEffect,
  notifyEffect,
  orderPath,
  runEffects,
  shipDeadline,
} from "./lifecycle";
import { expireOrderPayment, reconcilePendingPayments } from "./payments";
import * as repository from "./repository";

const SWEEP_LIMIT = 100;

function orderIdOf(data: JobPayload): string | null {
  return typeof data.order_id === "string" ? data.order_id : null;
}

export async function handleExpirePaymentJob(data: JobPayload): Promise<void> {
  const orderId = orderIdOf(data);
  if (orderId) await expireOrderPayment(orderId);
}

export async function enforceShipDeadline(orderId: string): Promise<boolean> {
  const settings = await getSettings();
  const effects: Effect[] = [];
  const cancelled = await effectTransaction(effects, async (tx) => {
    const order = await repository.lockOrderById(tx, orderId);
    if (order?.status !== "paid" || !order.paidAt) return false;
    if (shipDeadline(order.paidAt, settings.ship_deadline_days).getTime() > now().getTime()) return false;
    const result = await cancelPaid(tx, order, "ship_deadline_exceeded", null, { type: "system", id: null });
    effects.push(...result.effects);
    return true;
  });
  await runEffects(effects);
  return cancelled;
}

export async function handleShipDeadlineJob(data: JobPayload): Promise<void> {
  const orderId = orderIdOf(data);
  if (orderId) await enforceShipDeadline(orderId);
}

export async function handleShipDeadlineReminderJob(data: JobPayload): Promise<void> {
  const orderId = orderIdOf(data);
  if (!orderId) return;
  const order = await repository.findOrderById(orderId);
  if (order?.status !== "paid" || !order.paidAt) return;
  const settings = await getSettings();
  const deadline = formatDateTimeWib(shipDeadline(order.paidAt, settings.ship_deadline_days));
  await runEffects([
    emailEffect(order.sellerId, "ship_deadline_reminder", {
      order_number: order.orderNumber,
      deadline,
      url: appLink(orderPath(order.orderNumber, "selling")),
    }),
    notifyEffect(
      order.sellerId,
      order,
      "Segera kirim pesanan",
      `Kirim pesanan ${order.orderNumber} sebelum ${deadline} agar tidak dibatalkan otomatis.`,
    ),
  ]);
}

export async function autoComplete(orderId: string): Promise<boolean> {
  const effects: Effect[] = [];
  const completed = await effectTransaction(effects, async (tx) => {
    const order = await repository.lockOrderById(tx, orderId);
    if (order?.status !== "shipped" || !order.autoCompleteAt) return false;
    if (order.autoCompleteAt.getTime() > now().getTime()) return false;
    const result = await completeOrder(tx, order, { type: "system", id: null });
    effects.push(...result.effects);
    return true;
  });
  await runEffects(effects);
  return completed;
}

export async function handleAutoCompleteJob(data: JobPayload): Promise<void> {
  const orderId = orderIdOf(data);
  if (orderId) await autoComplete(orderId);
}

export async function handleAutoCompleteReminderJob(data: JobPayload): Promise<void> {
  const orderId = orderIdOf(data);
  if (!orderId) return;
  const order = await repository.findOrderById(orderId);
  if (order?.status !== "shipped" || !order.autoCompleteAt) return;
  const autoCompleteAt = formatDateTimeWib(order.autoCompleteAt);
  await runEffects([
    emailEffect(order.buyerId, "auto_complete_reminder", {
      order_number: order.orderNumber,
      auto_complete_at: autoCompleteAt,
      url: appLink(orderPath(order.orderNumber, "buying")),
    }),
    notifyEffect(
      order.buyerId,
      order,
      "Pesanan akan selesai otomatis",
      `Pesanan ${order.orderNumber} selesai otomatis pada ${autoCompleteAt}. Ajukan komplain sebelum itu jika ada masalah.`,
    ),
  ]);
}

async function safely(name: string, orderId: string, action: () => Promise<unknown>): Promise<void> {
  try {
    await action();
  } catch (error) {
    logger.error("order_sweep_failed", {
      step: name,
      order_id: orderId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

export async function sweepOrderTimers(): Promise<void> {
  const at = now();
  const settings = await getSettings();
  const unpaid = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.status, "pending_payment"), lte(orders.paymentExpiresAt, at)))
    .limit(SWEEP_LIMIT);
  for (const row of unpaid) await safely("expire_payment", row.id, () => expireOrderPayment(row.id));

  const shipCutoff = addDays(at, -settings.ship_deadline_days);
  const late = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.status, "paid"), lte(orders.paidAt, shipCutoff)))
    .limit(SWEEP_LIMIT);
  for (const row of late) await safely("ship_deadline", row.id, () => enforceShipDeadline(row.id));

  const due = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.status, "shipped"), lte(orders.autoCompleteAt, at)))
    .orderBy(sql`${orders.autoCompleteAt} asc`)
    .limit(SWEEP_LIMIT);
  for (const row of due) await safely("auto_complete", row.id, () => autoComplete(row.id));
}

export async function handleReconcilePendingJob(): Promise<void> {
  await reconcilePendingPayments();
}
