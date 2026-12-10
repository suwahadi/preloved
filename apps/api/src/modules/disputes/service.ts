import { addDays, addHours, type DisputeSenderRole, formatDateTimeWib } from "@preloved/shared";
import { eq } from "drizzle-orm";
import { getEnv } from "../../config/env";
import { db } from "../../db/client";
import { disputes, mediaObjects } from "../../db/schema";
import { appLink } from "../../lib/app-url";
import {
  adminAlertEffectOf,
  type Effect,
  emailEffect,
  jobEffect,
  notifyEffectOf,
  runEffects,
} from "../../lib/effects";
import { AppError, conflict, fieldError, invalidTransition, notFound } from "../../lib/errors";
import { publishEvent } from "../../lib/events/hub";
import { now } from "../../lib/time/clock";
import type { SessionUser } from "../../types";
import { discardStoredMedia, enforceUploadRate, type StoredMedia, storeImage } from "../media/service";
import { markDisputed, refundDisputedOrder, resumeShipped } from "../orders/lifecycle";
import { courierLabel } from "../orders/presenter";
import * as orderRepository from "../orders/repository";
import { getSettings } from "../settings/service";
import {
  CLOSED_STATUSES,
  disputePath,
  disputeRoleOf,
  OPEN_DISPUTE_STATUSES,
  presentDispute,
} from "./presenter";
import * as repository from "./repository";
import type { DisputeDetail, OpenDisputeForm, ReturnShipmentBody } from "./schemas";

export function disputeKeyPrefix(orderId: string) {
  return (mediaId: string) => `disputes/${orderId}/${mediaId}`;
}

export function notifyEffect(userIds: string[], disputeId: string, title: string, body: string): Effect {
  return notifyEffectOf(
    userIds.map((userId) => ({
      userId,
      type: "dispute",
      title,
      body,
      data: { url: disputePath(disputeId), dispute_id: disputeId },
    })),
  );
}

export function adminAlertEffect(disputeId: string, subject: string, body: string): Effect {
  return adminAlertEffectOf(subject, body, `/admin/disputes/${disputeId}`);
}

export async function storeDisputeImages(
  userId: string,
  orderId: string,
  files: Uint8Array[],
): Promise<StoredMedia[]> {
  if (files.length === 0) return [];
  enforceUploadRate(userId, files.length);
  const stored: StoredMedia[] = [];
  try {
    for (const bytes of files) {
      stored.push(
        await storeImage({
          bytes,
          bucket: "private",
          purpose: "dispute",
          uploadedBy: userId,
          keyPrefix: disputeKeyPrefix(orderId),
        }),
      );
    }
  } catch (error) {
    await Promise.all(stored.map((media) => discardStoredMedia(media)));
    throw error;
  }
  return stored;
}

export async function loadDisputeDetail(
  id: string,
  viewer: SessionUser,
  allowAdmin: boolean,
): Promise<{ detail: DisputeDetail; view: repository.DisputeViewRow }> {
  const view = await repository.findDisputeView(id);
  if (!view) throw notFound();
  const role = disputeRoleOf(view, viewer.id, allowAdmin && viewer.role === "admin");
  if (!role) throw notFound();
  const messages = await repository.listMessages(view.id);
  const attachments = await repository.attachmentsFor(messages.map((message) => message.id));
  return { detail: presentDispute(view, role, messages, attachments), view };
}

export async function getDispute(user: SessionUser, id: string): Promise<DisputeDetail> {
  return (await loadDisputeDetail(id, user, true)).detail;
}

export async function openDispute(
  user: SessionUser,
  orderNumber: string,
  form: Pick<OpenDisputeForm, "reason" | "description">,
  files: Uint8Array[],
): Promise<DisputeDetail> {
  const order = await orderRepository.findOrderByNumber(orderNumber);
  if (!order || order.buyerId !== user.id) throw notFound();
  if (
    order.status !== "shipped" ||
    (order.autoCompleteAt && order.autoCompleteAt.getTime() <= now().getTime())
  ) {
    throw conflict("DISPUTE_NOT_ALLOWED");
  }
  if (form.reason !== "not_received" && files.length === 0) {
    throw new AppError("DISPUTE_EVIDENCE_REQUIRED", 422);
  }
  const settings = await getSettings();
  const stored = await storeDisputeImages(user.id, order.id, files);
  let disputeId: string;
  let dueAt: Date;
  try {
    const result = await db.transaction(async (tx) => {
      const locked = await orderRepository.lockOrderById(tx, order.id);
      if (locked?.status !== "shipped") throw conflict("DISPUTE_NOT_ALLOWED");
      if (await repository.findDisputeByOrder(locked.id, tx)) throw conflict("DISPUTE_NOT_ALLOWED");
      const at = now();
      if (locked.autoCompleteAt && locked.autoCompleteAt.getTime() <= at.getTime()) {
        throw conflict("DISPUTE_NOT_ALLOWED");
      }
      const due = addHours(at, settings.dispute_seller_response_hours);
      if (stored.length > 0) await tx.insert(mediaObjects).values(stored);
      const [dispute] = await tx
        .insert(disputes)
        .values({
          orderId: locked.id,
          openedBy: user.id,
          reason: form.reason,
          description: form.description,
          status: "awaiting_seller_response",
          sellerResponseDueAt: due,
          createdAt: at,
          updatedAt: at,
        })
        .returning({ id: disputes.id });
      if (!dispute) throw new Error("dispute insert failed");
      const message = await repository.insertMessage(tx, {
        disputeId: dispute.id,
        senderId: user.id,
        senderRole: "buyer",
        body: form.description,
        at,
      });
      await repository.insertAttachments(
        tx,
        message.id,
        stored.map((media) => media.id),
      );
      await markDisputed(tx, locked, { type: "buyer", id: user.id });
      return { id: dispute.id, due };
    });
    disputeId = result.id;
    dueAt = result.due;
  } catch (error) {
    await Promise.all(stored.map((media) => discardStoredMedia(media)));
    throw error;
  }
  await runEffects([
    emailEffect(order.sellerId, "dispute_opened", {
      order_number: order.orderNumber,
      deadline: formatDateTimeWib(dueAt),
      url: appLink(disputePath(disputeId)),
    }),
    notifyEffect(
      [order.sellerId],
      disputeId,
      "Komplain diajukan",
      `Pembeli mengajukan komplain untuk pesanan ${order.orderNumber}. Tanggapi sebelum ${formatDateTimeWib(dueAt)}.`,
    ),
    notifyEffect(
      [order.buyerId],
      disputeId,
      "Komplain diajukan",
      `Komplain untuk pesanan ${order.orderNumber} sudah diajukan.`,
    ),
    adminAlertEffect(disputeId, "Sengketa baru", `Sengketa baru untuk pesanan ${order.orderNumber}.`),
    jobEffect(
      "dispute.seller-response-deadline",
      { dispute_id: disputeId },
      dueAt,
      `dispute-response-${disputeId}`,
    ),
    async () => {
      publishEvent([order.buyerId, order.sellerId], "order.updated", {
        order_number: order.orderNumber,
        status: "disputed",
      });
    },
  ]);
  return getDispute(user, disputeId);
}

export async function postMessage(
  user: SessionUser,
  id: string,
  body: string,
  files: Uint8Array[],
  options: { asAdmin: boolean },
): Promise<DisputeDetail> {
  const view = await repository.findDisputeView(id);
  if (!view) throw notFound();
  const role: DisputeSenderRole | null = options.asAdmin
    ? user.role === "admin"
      ? "admin"
      : null
    : disputeRoleOf(view, user.id, false);
  if (!role) throw notFound();
  const text = body.trim();
  if (text.length === 0 && files.length === 0) throw fieldError("body", "Tulis pesan atau lampirkan foto.");
  if (CLOSED_STATUSES.includes(view.status)) throw invalidTransition();
  const stored = await storeDisputeImages(user.id, view.order_id, files);
  let responded = false;
  try {
    responded = await db.transaction(async (tx) => {
      const dispute = await repository.lockDispute(tx, id);
      if (!dispute || CLOSED_STATUSES.includes(dispute.status)) throw invalidTransition();
      if (stored.length > 0) await tx.insert(mediaObjects).values(stored);
      const at = now();
      const message = await repository.insertMessage(tx, {
        disputeId: id,
        senderId: user.id,
        senderRole: role,
        body: text.length > 0 ? text : `Mengirim ${stored.length} foto`,
        at,
      });
      await repository.insertAttachments(
        tx,
        message.id,
        stored.map((media) => media.id),
      );
      if (role === "seller" && dispute.status === "awaiting_seller_response") {
        await tx
          .update(disputes)
          .set({ status: "under_review", sellerRespondedAt: at, updatedAt: at })
          .where(eq(disputes.id, id));
        return true;
      }
      await tx.update(disputes).set({ updatedAt: at }).where(eq(disputes.id, id));
      return false;
    });
  } catch (error) {
    await Promise.all(stored.map((media) => discardStoredMedia(media)));
    throw error;
  }
  const recipients = [view.buyer_id, view.seller_id].filter((userId) => userId !== user.id);
  const effects: Effect[] = [
    notifyEffect(
      recipients,
      id,
      "Pesan komplain baru",
      `Ada pesan baru di komplain pesanan ${view.order_number}.`,
    ),
  ];
  if (responded) {
    effects.push(
      emailEffect(view.buyer_id, "dispute_responded", {
        order_number: view.order_number,
        url: appLink(disputePath(id)),
      }),
      adminAlertEffect(
        id,
        "Penjual merespon sengketa",
        `Sengketa pesanan ${view.order_number} siap ditinjau.`,
      ),
    );
  }
  await runEffects(effects);
  return (await loadDisputeDetail(id, user, options.asAdmin || user.role === "admin")).detail;
}

export async function withdrawDispute(user: SessionUser, id: string): Promise<DisputeDetail> {
  const view = await repository.findDisputeView(id);
  if (!view || view.buyer_id !== user.id) throw notFound();
  const effects = await db.transaction(async (tx) => {
    const dispute = await repository.lockDispute(tx, id);
    if (!dispute || !OPEN_DISPUTE_STATUSES.includes(dispute.status)) throw invalidTransition();
    const order = await orderRepository.lockOrderById(tx, dispute.orderId);
    if (order?.status !== "disputed") throw invalidTransition();
    const at = now();
    await tx.update(disputes).set({ status: "withdrawn", updatedAt: at }).where(eq(disputes.id, id));
    await repository.insertMessage(tx, {
      disputeId: id,
      senderId: user.id,
      senderRole: "buyer",
      body: "Pembeli membatalkan komplain.",
      at,
    });
    const result = await resumeShipped(tx, order, { type: "buyer", id: user.id });
    return result.effects;
  });
  await runEffects([
    ...effects,
    notifyEffect(
      [view.seller_id],
      id,
      "Komplain dibatalkan",
      `Pembeli membatalkan komplain pesanan ${view.order_number}.`,
    ),
  ]);
  return getDispute(user, id);
}

export async function submitReturnShipment(
  user: SessionUser,
  id: string,
  body: ReturnShipmentBody,
): Promise<DisputeDetail> {
  const view = await repository.findDisputeView(id);
  if (!view || view.buyer_id !== user.id) throw notFound();
  const settings = await getSettings();
  const courierName = body.courier_code === "other" ? (body.courier_name ?? null) : null;
  const confirmDue = await db.transaction(async (tx) => {
    const dispute = await repository.lockDispute(tx, id);
    if (dispute?.status !== "awaiting_return" || dispute.returnShippedAt) throw invalidTransition();
    const at = now();
    const due = addDays(at, settings.dispute_return_confirm_days);
    await tx
      .update(disputes)
      .set({
        returnCourierCode: body.courier_code,
        returnCourierName: courierName,
        returnTrackingNumber: body.tracking_number,
        returnShippedAt: at,
        returnConfirmDueAt: due,
        updatedAt: at,
      })
      .where(eq(disputes.id, id));
    await repository.insertMessage(tx, {
      disputeId: id,
      senderId: user.id,
      senderRole: "buyer",
      body: `Barang retur dikirim: ${courierLabel(body.courier_code, courierName)} · resi ${body.tracking_number}`,
      at,
    });
    return due;
  });
  await runEffects([
    notifyEffect(
      [view.seller_id],
      id,
      "Barang retur dikirim",
      `Konfirmasi penerimaan retur sebelum ${formatDateTimeWib(confirmDue)}.`,
    ),
    jobEffect("dispute.return-deadlines", { dispute_id: id }, confirmDue, `dispute-return-confirm-${id}`),
  ]);
  return getDispute(user, id);
}

export async function confirmReturnReceived(user: SessionUser, id: string): Promise<DisputeDetail> {
  const view = await repository.findDisputeView(id);
  if (!view || view.seller_id !== user.id) throw notFound();
  const effects = await db.transaction(async (tx) => {
    const dispute = await repository.lockDispute(tx, id);
    if (dispute?.status !== "awaiting_return" || !dispute.returnShippedAt || dispute.returnReceivedAt) {
      throw invalidTransition();
    }
    const order = await orderRepository.lockOrderById(tx, dispute.orderId);
    if (order?.status !== "disputed") throw invalidTransition();
    const at = now();
    const result = await refundDisputedOrder(tx, order, { type: "seller", id: user.id });
    await tx
      .update(disputes)
      .set({
        status: "resolved",
        returnReceivedAt: at,
        refundAmount: order.totalAmount,
        resolvedAt: at,
        updatedAt: at,
      })
      .where(eq(disputes.id, id));
    await repository.insertMessage(tx, {
      disputeId: id,
      senderId: user.id,
      senderRole: "seller",
      body: "Penjual mengonfirmasi barang retur sudah diterima.",
      at,
    });
    return result.effects;
  });
  await runEffects([
    ...effects,
    ...[view.buyer_id, view.seller_id].map((userId) =>
      emailEffect(userId, "dispute_resolved", {
        order_number: view.order_number,
        resolution: "Refund setelah retur",
        note: "Barang retur sudah diterima penjual. Dana dikembalikan ke saldo pembeli.",
        url: appLink(disputePath(id)),
      }),
    ),
  ]);
  return getDispute(user, id);
}

export function maxDisputeImages(): number {
  return getEnv().DISPUTE_MAX_IMAGES;
}
