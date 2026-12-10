import {
  addDays,
  addHours,
  formatDateTimeWib,
  formatRupiah,
  type OrderActorType,
  type OrderCancelReason,
  type OrderStatus,
  orderCancelReasonLabels,
} from "@preloved/shared";
import { and, eq, inArray, ne } from "drizzle-orm";
import type { Transaction } from "../../db/client";
import { orders, payments, priceOffers, products } from "../../db/schema";
import { appLink } from "../../lib/app-url";
import {
  adminAlertEffectOf,
  type Effect,
  effectTransaction,
  emailEffect,
  jobEffect,
  notifyEffectOf,
  runEffects,
} from "../../lib/effects";
import { publishEvent } from "../../lib/events/hub";
import { now } from "../../lib/time/clock";
import { getSettings } from "../settings/service";
import { postLedgerEntries } from "../wallet/ledger";
import * as repository from "./repository";
import { assertTransition, calculatePlatformFee } from "./rules";

export type { Effect };
export { effectTransaction, emailEffect, jobEffect, runEffects };
export type Actor = { type: OrderActorType; id: string | null };

const HOUR_MS = 60 * 60_000;

export function orderPath(orderNumber: string, role: "buying" | "selling"): string {
  return role === "buying" ? `/account/orders/${orderNumber}` : `/dashboard/orders/${orderNumber}`;
}

export function walletPath(): string {
  return "/account/wallet";
}

export function notifyEffect(
  userId: string,
  order: repository.OrderRow,
  title: string,
  body: string,
): Effect {
  const role = userId === order.buyerId ? "buying" : "selling";
  return notifyEffectOf([
    {
      userId,
      type: "order",
      title,
      body,
      data: { url: orderPath(order.orderNumber, role), order_number: order.orderNumber },
    },
  ]);
}

export function orderUpdatedEffect(order: repository.OrderRow): Effect {
  return async () => {
    publishEvent([order.buyerId, order.sellerId], "order.updated", {
      order_number: order.orderNumber,
      status: order.status,
    });
  };
}

export function adminAlertEffect(subject: string, body: string, orderNumber: string): Effect {
  return adminAlertEffectOf(subject, body, `/admin/orders/${orderNumber}`);
}

async function transition(
  tx: Transaction,
  order: repository.OrderRow,
  to: OrderStatus,
  actor: Actor,
  at: Date,
  patch: Partial<typeof orders.$inferInsert>,
  data?: Record<string, unknown>,
): Promise<repository.OrderRow> {
  assertTransition(order.status, to);
  const [updated] = await tx
    .update(orders)
    .set({ ...patch, status: to, updatedAt: at })
    .where(eq(orders.id, order.id))
    .returning();
  if (!updated) throw new Error("order update failed");
  await repository.insertOrderEvent(tx, {
    orderId: order.id,
    fromStatus: order.status,
    toStatus: to,
    actorType: actor.type,
    actorId: actor.id,
    data,
    at,
  });
  return updated;
}

async function releaseReservation(tx: Transaction, order: repository.OrderRow, at: Date): Promise<void> {
  const product = await repository.lockProduct(tx, order.productId);
  if (product?.status === "reserved" && product.reservedOrderId === order.id) {
    await tx
      .update(products)
      .set({ status: "active", reservedUntil: null, reservedOrderId: null, updatedAt: at })
      .where(eq(products.id, product.id));
  }
}

export function shipDeadline(paidAt: Date, shipDeadlineDays: number): Date {
  return addDays(paidAt, shipDeadlineDays);
}

export async function markPaid(
  tx: Transaction,
  order: repository.OrderRow,
  paidAt: Date,
  paymentType: string | null,
): Promise<{ order: repository.OrderRow; effects: Effect[] }> {
  const at = now();
  const product = await repository.lockProduct(tx, order.productId);
  const updated = await transition(
    tx,
    order,
    "paid",
    { type: "system", id: null },
    at,
    { paidAt },
    {
      payment_type: paymentType,
    },
  );
  const effects: Effect[] = [];
  if (product && (product.reservedOrderId === order.id || ["active", "reserved"].includes(product.status))) {
    await tx
      .update(products)
      .set({ status: "sold", soldAt: at, reservedUntil: null, reservedOrderId: null, updatedAt: at })
      .where(eq(products.id, product.id));
  } else {
    effects.push(
      adminAlertEffect(
        "Produk tidak bisa ditandai terjual",
        `Pesanan ${order.orderNumber} dibayar, tetapi status produk ${product?.status ?? "tidak ada"}.`,
        order.orderNumber,
      ),
    );
  }
  if (order.offerId) {
    await tx.update(priceOffers).set({ status: "used" }).where(eq(priceOffers.id, order.offerId));
  }
  const otherOffers = order.offerId
    ? and(eq(priceOffers.productId, order.productId), ne(priceOffers.id, order.offerId))
    : eq(priceOffers.productId, order.productId);
  await tx
    .update(priceOffers)
    .set({ status: "expired" })
    .where(and(otherOffers, inArray(priceOffers.status, ["pending", "accepted"])));
  await tx.update(payments).set({ paidAt, updatedAt: at }).where(eq(payments.orderId, order.id));
  await postLedgerEntries(tx, [
    {
      userId: order.sellerId,
      bucket: "pending",
      direction: "credit",
      amount: order.totalAmount,
      entryType: "escrow_hold",
      referenceType: "order",
      referenceId: order.id,
      description: `Dana ditahan untuk pesanan ${order.orderNumber}`,
    },
  ]);

  const settings = await getSettings();
  const deadline = shipDeadline(paidAt, settings.ship_deadline_days);
  const title = order.productSnapshot.title;
  effects.push(
    emailEffect(order.buyerId, "order_paid_buyer", {
      order_number: order.orderNumber,
      product_title: title,
      url: appLink(orderPath(order.orderNumber, "buying")),
    }),
    emailEffect(order.sellerId, "order_paid_seller", {
      order_number: order.orderNumber,
      product_title: title,
      deadline: formatDateTimeWib(deadline),
      url: appLink(orderPath(order.orderNumber, "selling")),
    }),
    notifyEffect(order.buyerId, updated, "Pembayaran diterima", `Pembayaran untuk ${title} berhasil.`),
    notifyEffect(
      order.sellerId,
      updated,
      "Pesanan baru",
      `${title} sudah dibayar. Kirim sebelum ${formatDateTimeWib(deadline)}.`,
    ),
    jobEffect("order.ship-deadline", { order_id: order.id }, deadline, `ship-deadline-${order.id}`),
    orderUpdatedEffect(updated),
  );
  const reminderAt = new Date(deadline.getTime() - 24 * HOUR_MS);
  if (reminderAt.getTime() > at.getTime()) {
    effects.push(
      jobEffect(
        "order.ship-deadline-reminder",
        { order_id: order.id },
        reminderAt,
        `ship-reminder-${order.id}`,
      ),
    );
  }
  return { order: updated, effects };
}

export async function markLatePaid(
  tx: Transaction,
  order: repository.OrderRow,
  paidAt: Date,
): Promise<{ order: repository.OrderRow; effects: Effect[] }> {
  const at = now();
  const updated = await transition(tx, order, "late_paid", { type: "system", id: null }, at, { paidAt });
  await tx.update(payments).set({ paidAt, updatedAt: at }).where(eq(payments.orderId, order.id));
  await postLedgerEntries(tx, [
    {
      userId: order.buyerId,
      bucket: "available",
      direction: "credit",
      amount: order.totalAmount,
      entryType: "late_payment_refund",
      referenceType: "order",
      referenceId: order.id,
      description: `Pengembalian pembayaran terlambat ${order.orderNumber}`,
    },
  ]);
  const amount = formatRupiah(order.totalAmount);
  return {
    order: updated,
    effects: [
      emailEffect(order.buyerId, "late_payment_refunded", {
        order_number: order.orderNumber,
        amount,
        url: appLink(walletPath()),
      }),
      notifyEffect(
        order.buyerId,
        updated,
        "Pembayaran terlambat dikembalikan",
        `Dana ${amount} masuk ke saldo kamu.`,
      ),
      adminAlertEffect(
        "Pembayaran terlambat",
        `Pesanan ${order.orderNumber} dibayar setelah kedaluwarsa. Dana ${amount} dikembalikan ke saldo pembeli.`,
        order.orderNumber,
      ),
      orderUpdatedEffect(updated),
    ],
  };
}

export async function expireUnpaid(
  tx: Transaction,
  order: repository.OrderRow,
  data: Record<string, unknown>,
): Promise<{ order: repository.OrderRow; effects: Effect[] }> {
  const at = now();
  const updated = await transition(tx, order, "expired", { type: "system", id: null }, at, {}, data);
  await releaseReservation(tx, order, at);
  return {
    order: updated,
    effects: [
      notifyEffect(
        order.buyerId,
        updated,
        "Pesanan kedaluwarsa",
        `Pembayaran untuk ${order.productSnapshot.title} tidak diterima sampai batas waktu.`,
      ),
      orderUpdatedEffect(updated),
    ],
  };
}

export async function cancelUnpaid(
  tx: Transaction,
  order: repository.OrderRow,
  reason: "buyer_cancelled" | "payment_failed",
  actor: Actor,
): Promise<{ order: repository.OrderRow; effects: Effect[] }> {
  const at = now();
  const updated = await transition(tx, order, "cancelled", actor, at, {
    cancelReason: reason,
    cancelledAt: at,
  });
  await releaseReservation(tx, order, at);
  return { order: updated, effects: [orderUpdatedEffect(updated)] };
}

export async function cancelPaid(
  tx: Transaction,
  order: repository.OrderRow,
  reason: OrderCancelReason,
  note: string | null,
  actor: Actor,
): Promise<{ order: repository.OrderRow; effects: Effect[] }> {
  const at = now();
  const updated = await transition(
    tx,
    order,
    "cancelled",
    actor,
    at,
    { cancelReason: reason, cancelNote: note, cancelledAt: at },
    { reason },
  );
  const product = await repository.lockProduct(tx, order.productId);
  if (product && product.status === "sold") {
    await tx.update(products).set({ status: "archived", updatedAt: at }).where(eq(products.id, product.id));
  }
  await postLedgerEntries(tx, [
    {
      userId: order.sellerId,
      bucket: "pending",
      direction: "debit",
      amount: order.totalAmount,
      entryType: "order_refund",
      referenceType: "order",
      referenceId: order.id,
      description: `Pesanan ${order.orderNumber} dibatalkan`,
    },
    {
      userId: order.buyerId,
      bucket: "available",
      direction: "credit",
      amount: order.totalAmount,
      entryType: "order_refund",
      referenceType: "order",
      referenceId: order.id,
      description: `Refund pesanan ${order.orderNumber}`,
    },
  ]);
  const reasonLabel = orderCancelReasonLabels[reason];
  const amount = formatRupiah(order.totalAmount);
  return {
    order: updated,
    effects: [
      emailEffect(order.buyerId, "order_cancelled", {
        order_number: order.orderNumber,
        reason: reasonLabel,
        url: appLink(orderPath(order.orderNumber, "buying")),
      }),
      emailEffect(order.sellerId, "order_cancelled", {
        order_number: order.orderNumber,
        reason: reasonLabel,
        url: appLink(orderPath(order.orderNumber, "selling")),
      }),
      emailEffect(order.buyerId, "refund_credited", {
        order_number: order.orderNumber,
        amount,
        url: appLink(walletPath()),
      }),
      notifyEffect(
        order.buyerId,
        updated,
        "Pesanan dibatalkan",
        `${reasonLabel}. Dana ${amount} masuk saldo.`,
      ),
      notifyEffect(order.sellerId, updated, "Pesanan dibatalkan", reasonLabel),
      orderUpdatedEffect(updated),
    ],
  };
}

export async function completeOrder(
  tx: Transaction,
  order: repository.OrderRow,
  actor: Actor,
): Promise<{ order: repository.OrderRow; effects: Effect[] }> {
  const at = now();
  const updated = await transition(tx, order, "completed", actor, at, { completedAt: at });
  const fee = calculatePlatformFee(order.itemPrice, {
    percent: Number(order.platformFeePercent),
    flatIdr: order.platformFeeFlatIdr,
    maxIdr: order.platformFeeMaxIdr,
  });
  const appliedFee = Math.min(fee, order.platformFeeAmount);
  await postLedgerEntries(tx, [
    {
      userId: order.sellerId,
      bucket: "pending",
      direction: "debit",
      amount: order.totalAmount,
      entryType: "escrow_release",
      referenceType: "order",
      referenceId: order.id,
      description: `Dana pesanan ${order.orderNumber} dirilis`,
    },
    {
      userId: order.sellerId,
      bucket: "available",
      direction: "credit",
      amount: order.totalAmount,
      entryType: "escrow_release",
      referenceType: "order",
      referenceId: order.id,
      description: `Dana pesanan ${order.orderNumber} dirilis`,
    },
    {
      userId: order.sellerId,
      bucket: "available",
      direction: "debit",
      amount: appliedFee,
      entryType: "platform_fee",
      referenceType: "order",
      referenceId: order.id,
      description: `Biaya platform pesanan ${order.orderNumber}`,
    },
  ]);
  const net = formatRupiah(order.totalAmount - appliedFee);
  return {
    order: updated,
    effects: [
      emailEffect(order.sellerId, "order_completed_seller", {
        order_number: order.orderNumber,
        amount: net,
        url: appLink(walletPath()),
      }),
      notifyEffect(order.sellerId, updated, "Pesanan selesai", `Dana bersih ${net} masuk saldo tersedia.`),
      notifyEffect(order.buyerId, updated, "Pesanan selesai", `Terima kasih. Beri ulasan untuk penjual.`),
      orderUpdatedEffect(updated),
    ],
  };
}

export async function markShipped(
  tx: Transaction,
  order: repository.OrderRow,
  shipment: { courierCode: string; courierName: string | null; trackingNumber: string; courierLabel: string },
  actor: Actor,
): Promise<{ order: repository.OrderRow; effects: Effect[] }> {
  const at = now();
  const settings = await getSettings();
  const autoCompleteAt = addDays(at, settings.auto_complete_days);
  const updated = await transition(
    tx,
    order,
    "shipped",
    actor,
    at,
    {
      courierCode: shipment.courierCode,
      courierName: shipment.courierName,
      trackingNumber: shipment.trackingNumber,
      shippedAt: at,
      autoCompleteAt,
    },
    { courier_code: shipment.courierCode, tracking_number: shipment.trackingNumber },
  );
  const effects: Effect[] = [
    emailEffect(order.buyerId, "order_shipped", {
      order_number: order.orderNumber,
      courier: shipment.courierLabel,
      tracking_number: shipment.trackingNumber,
      url: appLink(orderPath(order.orderNumber, "buying")),
    }),
    notifyEffect(
      order.buyerId,
      updated,
      "Pesanan dikirim",
      `${shipment.courierLabel} · resi ${shipment.trackingNumber}`,
    ),
    jobEffect("order.auto-complete", { order_id: order.id }, autoCompleteAt, `auto-complete-${order.id}`),
    orderUpdatedEffect(updated),
  ];
  const reminderAt = autoCompleteReminderAt(autoCompleteAt);
  if (reminderAt.getTime() > at.getTime()) {
    effects.push(
      jobEffect(
        "order.auto-complete-reminder",
        { order_id: order.id },
        reminderAt,
        `auto-complete-reminder-${order.id}`,
      ),
    );
  }
  return { order: updated, effects };
}

export function autoCompleteReminderAt(autoCompleteAt: Date): Date {
  return addHours(autoCompleteAt, -24);
}

export async function markDisputed(
  tx: Transaction,
  order: repository.OrderRow,
  actor: Actor,
): Promise<repository.OrderRow> {
  return transition(tx, order, "disputed", actor, now(), {});
}

export const MIN_AUTO_COMPLETE_AFTER_DISPUTE_MS = 24 * HOUR_MS;

export async function resumeShipped(
  tx: Transaction,
  order: repository.OrderRow,
  actor: Actor,
): Promise<{ order: repository.OrderRow; effects: Effect[] }> {
  const at = now();
  const minimum = at.getTime() + MIN_AUTO_COMPLETE_AFTER_DISPUTE_MS;
  const previous = order.autoCompleteAt?.getTime() ?? 0;
  const autoCompleteAt = new Date(Math.max(previous, minimum));
  const updated = await transition(
    tx,
    order,
    "shipped",
    actor,
    at,
    { autoCompleteAt },
    { dispute: "withdrawn" },
  );
  return {
    order: updated,
    effects: [
      jobEffect(
        "order.auto-complete",
        { order_id: order.id },
        autoCompleteAt,
        `auto-complete-${order.id}-${autoCompleteAt.getTime()}`,
      ),
      orderUpdatedEffect(updated),
    ],
  };
}

function refundEntries(order: repository.OrderRow, amount: number, kind: "full" | "partial") {
  return {
    seller: {
      userId: order.sellerId,
      bucket: "pending" as const,
      direction: "debit" as const,
      amount: order.totalAmount,
      entryType: kind === "full" ? ("order_refund" as const) : ("escrow_release" as const),
      referenceType: "order" as const,
      referenceId: order.id,
      description:
        kind === "full"
          ? `Refund sengketa pesanan ${order.orderNumber}`
          : `Dana sengketa pesanan ${order.orderNumber} dirilis`,
    },
    buyer: {
      userId: order.buyerId,
      bucket: "available" as const,
      direction: "credit" as const,
      amount,
      entryType: kind === "full" ? ("order_refund" as const) : ("partial_refund" as const),
      referenceType: "order" as const,
      referenceId: order.id,
      description:
        kind === "full"
          ? `Refund pesanan ${order.orderNumber}`
          : `Refund sebagian pesanan ${order.orderNumber}`,
    },
  };
}

export async function refundDisputedOrder(
  tx: Transaction,
  order: repository.OrderRow,
  actor: Actor,
): Promise<{ order: repository.OrderRow; effects: Effect[] }> {
  const at = now();
  const updated = await transition(
    tx,
    order,
    "refunded",
    actor,
    at,
    { refundedAt: at },
    { refund: order.totalAmount },
  );
  const entries = refundEntries(order, order.totalAmount, "full");
  await postLedgerEntries(tx, [entries.seller, entries.buyer]);
  const amount = formatRupiah(order.totalAmount);
  return {
    order: updated,
    effects: [
      emailEffect(order.buyerId, "refund_credited", {
        order_number: order.orderNumber,
        amount,
        url: appLink(walletPath()),
      }),
      notifyEffect(order.buyerId, updated, "Refund diterima", `Dana ${amount} masuk ke saldo kamu.`),
      notifyEffect(
        order.sellerId,
        updated,
        "Pesanan direfund",
        `Pesanan ${order.orderNumber} direfund ke pembeli.`,
      ),
      orderUpdatedEffect(updated),
    ],
  };
}

export function partialRefundFee(order: repository.OrderRow, refundAmount: number): number {
  const fee = calculatePlatformFee(Math.max(0, order.itemPrice - refundAmount), {
    percent: Number(order.platformFeePercent),
    flatIdr: order.platformFeeFlatIdr,
    maxIdr: order.platformFeeMaxIdr,
  });
  return Math.max(0, Math.min(fee, order.platformFeeAmount, order.totalAmount - refundAmount));
}

export async function partiallyRefundOrder(
  tx: Transaction,
  order: repository.OrderRow,
  refundAmount: number,
  actor: Actor,
): Promise<{ order: repository.OrderRow; effects: Effect[]; fee: number }> {
  const at = now();
  const fee = partialRefundFee(order, refundAmount);
  const updated = await transition(
    tx,
    order,
    "partially_refunded",
    actor,
    at,
    { refundedAt: at },
    { refund: refundAmount, platform_fee: fee },
  );
  const entries = refundEntries(order, refundAmount, "partial");
  await postLedgerEntries(tx, [
    entries.seller,
    entries.buyer,
    {
      userId: order.sellerId,
      bucket: "available",
      direction: "credit",
      amount: order.totalAmount - refundAmount,
      entryType: "escrow_release",
      referenceType: "order",
      referenceId: order.id,
      description: `Dana pesanan ${order.orderNumber} dirilis setelah refund sebagian`,
    },
    {
      userId: order.sellerId,
      bucket: "available",
      direction: "debit",
      amount: fee,
      entryType: "platform_fee",
      referenceType: "order",
      referenceId: order.id,
      description: `Biaya platform pesanan ${order.orderNumber}`,
    },
  ]);
  const refund = formatRupiah(refundAmount);
  const net = formatRupiah(order.totalAmount - refundAmount - fee);
  return {
    order: updated,
    fee,
    effects: [
      emailEffect(order.buyerId, "refund_credited", {
        order_number: order.orderNumber,
        amount: refund,
        url: appLink(walletPath()),
      }),
      notifyEffect(order.buyerId, updated, "Refund sebagian diterima", `Dana ${refund} masuk ke saldo kamu.`),
      notifyEffect(order.sellerId, updated, "Refund sebagian", `Dana bersih ${net} masuk saldo tersedia.`),
      orderUpdatedEffect(updated),
    ],
  };
}
