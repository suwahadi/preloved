import { toWibIso, toWibIsoOrNull } from "@preloved/shared";
import { db } from "../../db/client";
import { appLink } from "../../lib/app-url";
import { queueAdminAlert } from "../../lib/email/service";
import { AppError, invalidTransition, notFound } from "../../lib/errors";
import { offsetMeta } from "../../lib/openapi";
import { DAY, enforceRateLimit } from "../../lib/rate-limit";
import { now } from "../../lib/time/clock";
import type { SessionUser } from "../../types";
import { writeAuditLog } from "../admin/audit";
import * as repository from "./repository";
import type {
  AdminReport,
  AdminReportDetail,
  AdminReportQuery,
  CreateReportBody,
  ReportReceipt,
  ResolveReportBody,
} from "./schemas";

const CONTEXT_SPAN = 10;

type AuditActor = { adminId: string; ipAddress: string; userAgent: string | null };

function receipt(row: repository.ReportRow): ReportReceipt {
  return { id: row.id, status: row.status, created_at: toWibIso(row.createdAt) };
}

async function buildContext(
  reporter: SessionUser,
  body: CreateReportBody,
): Promise<{ label: string } & Record<string, unknown>> {
  if (body.target_type === "product") {
    const product = await repository.findProductTarget(body.target_id);
    if (!product) throw notFound();
    if (product.seller_id === reporter.id) throw new AppError("FORBIDDEN", 403);
    return { label: product.title, product };
  }
  if (body.target_type === "user") {
    if (body.target_id === reporter.id) throw new AppError("FORBIDDEN", 403);
    const user = await repository.findUserTarget(body.target_id);
    if (!user) throw notFound();
    return { label: user.username ? `@${user.username}` : user.name, user };
  }
  if (body.target_type === "message") {
    const message = await repository.findMessageTarget(body.target_id);
    if (!message || (message.buyer_id !== reporter.id && message.seller_id !== reporter.id)) throw notFound();
    if (message.sender_id === reporter.id) throw new AppError("FORBIDDEN", 403);
    const messages = await repository.messagesAround(message.conversation_id, message.id, CONTEXT_SPAN);
    return {
      label: (message.body ?? "Pesan foto").slice(0, 120),
      conversation_id: message.conversation_id,
      product_id: message.product_id,
      buyer_id: message.buyer_id,
      seller_id: message.seller_id,
      reported_message_id: message.id,
      reported_user_id: message.sender_id,
      messages,
    };
  }
  const review = await repository.findReviewTarget(body.target_id);
  if (!review) throw notFound();
  return { label: (review.comment ?? `Rating ${review.rating}`).slice(0, 120), review };
}

export async function createReport(reporter: SessionUser, body: CreateReportBody): Promise<ReportReceipt> {
  const existing = await repository.findOpenReport(reporter.id, body.target_type, body.target_id);
  if (existing) return receipt(existing);
  const context = await buildContext(reporter, body);
  enforceRateLimit("report-create", reporter.id, 20, DAY);
  const row = await repository.insertReport({
    reporterId: reporter.id,
    targetType: body.target_type,
    targetId: body.target_id,
    reason: body.reason,
    note: body.note && body.note.length > 0 ? body.note : null,
    context,
    createdAt: now(),
  });
  return receipt(row);
}

function presentAdmin(row: repository.ReportWithReporter): AdminReport {
  const context = row.context ?? {};
  return {
    id: row.id,
    target_type: row.targetType,
    target_id: row.targetId,
    reason: row.reason,
    note: row.note,
    status: row.status,
    reporter: { id: row.reporterId, name: row.reporterName, email: row.reporterEmail },
    target_label: typeof context.label === "string" ? context.label : null,
    handled_by: row.handledBy,
    handled_at: toWibIsoOrNull(row.handledAt),
    action_note: row.actionNote,
    created_at: toWibIso(row.createdAt),
  };
}

export async function listReports(query: AdminReportQuery) {
  const { rows, total } = await repository.listReports(query, query.page, query.limit);
  return { data: rows.map(presentAdmin), meta: offsetMeta(query.page, query.limit, total) };
}

export async function getReport(actor: AuditActor, id: string): Promise<AdminReportDetail> {
  const row = await repository.findReport(id);
  if (!row) throw notFound();
  if (row.targetType === "message") {
    await writeAuditLog({
      ...actor,
      action: "report.view_chat",
      targetType: "report",
      targetId: row.id,
      after: { conversation_id: row.context?.conversation_id ?? null },
    });
  }
  return { ...presentAdmin(row), context: row.context ?? {} };
}

export async function resolveReport(
  actor: AuditActor,
  id: string,
  body: ResolveReportBody,
): Promise<AdminReportDetail> {
  await db.transaction(async (tx) => {
    const row = await repository.lockReport(tx, id);
    if (!row) throw notFound();
    if (row.status !== "open") throw invalidTransition();
    const at = now();
    await repository.updateReport(tx, id, {
      status: body.status,
      handledBy: actor.adminId,
      handledAt: at,
      actionNote: body.note,
    });
    await writeAuditLog(
      {
        ...actor,
        action: "report.resolve",
        targetType: "report",
        targetId: id,
        before: { status: row.status },
        after: { status: body.status },
        reason: body.note,
      },
      tx,
    );
  });
  const updated = await repository.findReport(id);
  if (!updated) throw notFound();
  return { ...presentAdmin(updated), context: updated.context ?? {} };
}

export async function sendDailySummary(): Promise<void> {
  const counts = await repository.countOpenSince(new Date(now().getTime() - DAY));
  if (counts.recent === 0) return;
  await queueAdminAlert(
    "Ringkasan laporan harian",
    `${counts.recent} laporan baru dalam 24 jam terakhir. Total laporan terbuka: ${counts.open}.`,
    appLink("/admin/reports"),
  );
}
