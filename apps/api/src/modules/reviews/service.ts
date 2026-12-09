import { addDays, toWibIso } from "@preloved/shared";
import { eq } from "drizzle-orm";
import { db } from "../../db/client";
import { isUniqueViolation } from "../../db/errors";
import { reviews } from "../../db/schema";
import { runEffects } from "../../lib/effects";
import { conflict, notFound } from "../../lib/errors";
import { offsetMeta } from "../../lib/openapi";
import { now } from "../../lib/time/clock";
import type { SessionUser } from "../../types";
import { writeAuditLog } from "../admin/audit";
import { notify } from "../notifications/service";
import * as orderRepository from "../orders/repository";
import { getSettings } from "../settings/service";
import * as repository from "./repository";
import type { AdminReview, AdminReviewsQuery, Review, ReviewBody } from "./schemas";

export type AdminContext = { adminId: string; ipAddress: string; userAgent: string | null };

function presentAdmin(row: repository.AdminReviewRow): AdminReview {
  return {
    id: row.id,
    order_number: row.order_number,
    rating: row.rating,
    comment: row.comment,
    status: row.status,
    created_at: toWibIso(row.created_at),
    hidden_reason: row.hidden_reason,
    product_title: row.product_title,
    reviewer: { id: row.reviewer_id, name: row.reviewer_name },
    seller: { id: row.seller_id, name: row.seller_name, username: row.seller_username },
    report_count: row.report_count,
  };
}

export async function createReview(
  user: SessionUser,
  orderNumber: string,
  body: ReviewBody,
): Promise<Review> {
  const order = await orderRepository.findOrderByNumber(orderNumber);
  if (!order || order.buyerId !== user.id) throw notFound();
  const settings = await getSettings();
  if (
    order.status !== "completed" ||
    !order.completedAt ||
    addDays(order.completedAt, settings.review_window_days).getTime() <= now().getTime()
  ) {
    throw conflict("REVIEW_NOT_ALLOWED");
  }
  const comment = body.comment && body.comment.length > 0 ? body.comment : null;
  let row: repository.ReviewRow | undefined;
  try {
    [row] = await db
      .insert(reviews)
      .values({
        orderId: order.id,
        reviewerId: user.id,
        sellerId: order.sellerId,
        rating: body.rating,
        comment,
        createdAt: now(),
      })
      .returning();
  } catch (error) {
    if (isUniqueViolation(error, "reviews_order_unique")) throw conflict("REVIEW_ALREADY_EXISTS");
    throw error;
  }
  if (!row) throw new Error("review insert failed");
  await runEffects([
    () =>
      notify([
        {
          userId: order.sellerId,
          type: "review",
          title: "Ulasan baru",
          body: `Pembeli memberi ${body.rating} bintang untuk ${order.productSnapshot.title}.`,
          data: { url: "/dashboard/reviews", order_number: order.orderNumber },
        },
      ]),
  ]);
  return {
    id: row.id,
    order_number: order.orderNumber,
    rating: row.rating,
    comment: row.comment,
    status: row.status,
    created_at: toWibIso(row.createdAt),
  };
}

export async function listAdminReviews(query: AdminReviewsQuery) {
  const { rows, total } = await repository.listAdminReviews(query);
  return { data: rows.map(presentAdmin), meta: offsetMeta(query.page, query.limit, total) };
}

export async function setReviewVisibility(
  context: AdminContext,
  id: string,
  hidden: boolean,
  reason: string,
): Promise<AdminReview> {
  await db.transaction(async (tx) => {
    const review = await repository.lockReview(tx, id);
    if (!review) throw notFound();
    const status = hidden ? "hidden" : "visible";
    await tx
      .update(reviews)
      .set({ status, hiddenReason: hidden ? reason : null })
      .where(eq(reviews.id, id));
    await writeAuditLog(
      {
        ...context,
        action: hidden ? "review.hide" : "review.unhide",
        targetType: "review",
        targetId: id,
        before: { status: review.status },
        after: { status },
        reason,
      },
      tx,
    );
  });
  const row = await repository.findAdminReview(id);
  if (!row) throw notFound();
  return presentAdmin(row);
}
