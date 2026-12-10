import {
  addDays,
  type DisputeResolution,
  disputeResolutionLabels,
  formatDateTimeWib,
  formatRupiah,
} from "@preloved/shared";
import { eq } from "drizzle-orm";
import { db } from "../../db/client";
import { disputes } from "../../db/schema";
import { appLink } from "../../lib/app-url";
import { type Effect, emailEffect, jobEffect, runEffects, stageEffects } from "../../lib/effects";
import { AppError, invalidTransition, notFound } from "../../lib/errors";
import { offsetMeta } from "../../lib/openapi";
import { now } from "../../lib/time/clock";
import type { SessionUser } from "../../types";
import { writeAuditLog } from "../admin/audit";
import * as chatRepository from "../chat/repository";
import { buildMessages } from "../chat/service";
import { completeOrder, partiallyRefundOrder, refundDisputedOrder } from "../orders/lifecycle";
import * as orderRepository from "../orders/repository";
import { getSettings } from "../settings/service";
import { disputePath, presentAdminSummary, RESOLVABLE_STATUSES } from "./presenter";
import * as repository from "./repository";
import type { AdminDisputeDetail, AdminDisputesQuery, DisputeDetail, ResolveDisputeBody } from "./schemas";
import { adminAlertEffect, loadDisputeDetail, notifyEffect, postMessage } from "./service";

export type AdminContext = { adminId: string; ipAddress: string; userAgent: string | null };

const CHAT_CONTEXT_LIMIT = 200;

export async function listAdminDisputes(query: AdminDisputesQuery) {
  const { rows, total } = await repository.listDisputeViews(query.status, query.page, query.limit);
  return { data: rows.map(presentAdminSummary), meta: offsetMeta(query.page, query.limit, total) };
}

export async function getAdminDispute(
  admin: SessionUser,
  context: AdminContext,
  id: string,
): Promise<AdminDisputeDetail> {
  const { detail, view } = await loadDisputeDetail(id, admin, true);
  const conversationId = await repository.findOrderConversationId(view.product_id, view.buyer_id);
  let chat: AdminDisputeDetail["chat"] = [];
  if (conversationId) {
    const rows = await chatRepository.listMessages(conversationId, null, CHAT_CONTEXT_LIMIT);
    chat = await buildMessages(rows.reverse(), view.buyer_id);
    await writeAuditLog({
      ...context,
      action: "dispute.view_chat",
      targetType: "dispute",
      targetId: id,
      after: { conversation_id: conversationId, messages: rows.length },
    });
  }
  const total = Number(view.total_amount);
  return {
    ...detail,
    chat,
    partial_refund_max: Math.max(0, total - 1),
    platform_fee_amount: Number(view.platform_fee_amount),
  };
}

function resolutionEmails(
  view: repository.DisputeViewRow,
  resolution: DisputeResolution,
  note: string,
): Effect[] {
  return [view.buyer_id, view.seller_id].map((userId) =>
    emailEffect(userId, "dispute_resolved", {
      order_number: view.order_number,
      resolution: disputeResolutionLabels[resolution],
      note,
      url: appLink(disputePath(view.id)),
    }),
  );
}

export async function resolveDispute(
  admin: SessionUser,
  context: AdminContext,
  id: string,
  body: ResolveDisputeBody,
): Promise<DisputeDetail> {
  const view = await repository.findDisputeView(id);
  if (!view) throw notFound();
  const settings = await getSettings();
  const actor = { type: "admin" as const, id: admin.id };
  const outcome = await db.transaction(async (tx) => {
    const dispute = await repository.lockDispute(tx, id);
    if (!dispute || !RESOLVABLE_STATUSES.includes(dispute.status)) throw invalidTransition();
    if (dispute.status === "awaiting_return" && body.resolution === "refund_after_return")
      throw invalidTransition();
    const order = await orderRepository.lockOrderById(tx, dispute.orderId);
    if (order?.status !== "disputed") throw invalidTransition();
    const at = now();
    const effects: Effect[] = [];
    let patch: Partial<typeof disputes.$inferInsert>;
    let message: string;
    switch (body.resolution) {
      case "release_to_seller": {
        effects.push(...(await completeOrder(tx, order, actor)).effects);
        patch = { status: "resolved", refundAmount: null };
        message = "Dana dirilis ke penjual.";
        break;
      }
      case "refund_full": {
        effects.push(...(await refundDisputedOrder(tx, order, actor)).effects);
        patch = { status: "resolved", refundAmount: order.totalAmount };
        message = `Refund penuh ${formatRupiah(order.totalAmount)} ke saldo pembeli.`;
        break;
      }
      case "refund_partial": {
        const amount = body.refund_amount ?? 0;
        if (amount <= 0 || amount >= order.totalAmount) {
          throw new AppError("REFUND_AMOUNT_INVALID", 422, {
            details: [
              {
                field: "refund_amount",
                message: `Nominal refund harus lebih dari 0 dan kurang dari ${formatRupiah(order.totalAmount)}.`,
              },
            ],
          });
        }
        effects.push(...(await partiallyRefundOrder(tx, order, amount, actor)).effects);
        patch = { status: "resolved", refundAmount: amount };
        message = `Refund sebagian ${formatRupiah(amount)} ke saldo pembeli. Sisa dana dirilis ke penjual.`;
        break;
      }
      case "refund_after_return": {
        const shipDue = addDays(at, settings.dispute_return_ship_days);
        patch = { status: "awaiting_return", returnShipDueAt: shipDue, refundAmount: order.totalAmount };
        message = `Pembeli mengirim barang retur sebelum ${formatDateTimeWib(shipDue)}. Refund penuh setelah penjual menerima retur.`;
        effects.push(
          jobEffect("dispute.return-deadlines", { dispute_id: id }, shipDue, `dispute-return-ship-${id}`),
        );
        break;
      }
    }
    const finalized = patch.status === "resolved";
    await tx
      .update(disputes)
      .set({
        ...patch,
        resolution: body.resolution,
        resolutionNote: body.note,
        resolvedBy: admin.id,
        resolvedAt: finalized ? at : null,
        updatedAt: at,
      })
      .where(eq(disputes.id, id));
    await repository.insertMessage(tx, {
      disputeId: id,
      senderId: admin.id,
      senderRole: "admin",
      body: `Keputusan admin: ${disputeResolutionLabels[body.resolution]}. ${message} Catatan: ${body.note}`,
      at,
    });
    await writeAuditLog(
      {
        ...context,
        action: "dispute.resolve",
        targetType: "dispute",
        targetId: id,
        before: { status: dispute.status, order_status: order.status },
        after: {
          status: patch.status,
          resolution: body.resolution,
          refund_amount: patch.refundAmount ?? null,
        },
        reason: body.note,
      },
      tx,
    );
    await stageEffects(tx, effects);
    return { effects, message };
  });
  await runEffects([
    ...outcome.effects,
    ...resolutionEmails(view, body.resolution, `${outcome.message} ${body.note}`),
    notifyEffect(
      [view.buyer_id, view.seller_id],
      id,
      "Keputusan sengketa",
      `${disputeResolutionLabels[body.resolution]} untuk pesanan ${view.order_number}.`,
    ),
  ]);
  return (await loadDisputeDetail(id, admin, true)).detail;
}

export async function postAdminMessage(
  admin: SessionUser,
  context: AdminContext,
  id: string,
  body: string,
  files: Uint8Array[],
): Promise<DisputeDetail> {
  const detail = await postMessage(admin, id, body, files, { asAdmin: true });
  await writeAuditLog({
    ...context,
    action: "dispute.message",
    targetType: "dispute",
    targetId: id,
    after: { attachments: files.length },
  });
  return detail;
}

export async function handleSellerResponseDeadline(disputeId: string): Promise<boolean> {
  const moved = await db.transaction(async (tx) => {
    const dispute = await repository.lockDispute(tx, disputeId);
    if (dispute?.status !== "awaiting_seller_response") return null;
    const at = now();
    if (dispute.sellerResponseDueAt.getTime() > at.getTime()) return null;
    await tx
      .update(disputes)
      .set({ status: "under_review", updatedAt: at })
      .where(eq(disputes.id, disputeId));
    return dispute;
  });
  if (!moved) return false;
  const view = await repository.findDisputeView(disputeId);
  await runEffects([
    adminAlertEffect(
      disputeId,
      "Penjual tidak merespon sengketa",
      `Batas respon penjual untuk pesanan ${view?.order_number ?? ""} sudah lewat. Sengketa siap diputuskan.`,
    ),
  ]);
  return true;
}

export async function handleReturnDeadlines(disputeId: string): Promise<void> {
  const dispute = await repository.findDispute(disputeId);
  if (dispute?.status !== "awaiting_return") return;
  const at = now().getTime();
  const view = await repository.findDisputeView(disputeId);
  const orderNumber = view?.order_number ?? "";
  if (!dispute.returnShippedAt && dispute.returnShipDueAt && dispute.returnShipDueAt.getTime() <= at) {
    await runEffects([
      adminAlertEffect(
        disputeId,
        "Pembeli belum mengirim retur",
        `Batas kirim retur pesanan ${orderNumber} sudah lewat. Admin bisa memutuskan dana dirilis ke penjual.`,
      ),
    ]);
    return;
  }
  if (
    dispute.returnShippedAt &&
    !dispute.returnReceivedAt &&
    dispute.returnConfirmDueAt &&
    dispute.returnConfirmDueAt.getTime() <= at
  ) {
    await runEffects([
      adminAlertEffect(
        disputeId,
        "Penjual belum konfirmasi retur",
        `Batas konfirmasi retur pesanan ${orderNumber} sudah lewat. Admin memutuskan berdasarkan resi retur.`,
      ),
    ]);
  }
}

export async function sweepDisputeTimers(): Promise<void> {
  for (const row of await repository.dueSellerResponses(now())) {
    await handleSellerResponseDeadline(row.id);
  }
}
