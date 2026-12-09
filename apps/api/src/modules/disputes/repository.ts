import type { DisputeSenderRole, DisputeStatus } from "@preloved/shared";
import { and, asc, eq, inArray, lte, sql } from "drizzle-orm";
import { type DbExecutor, db, type Transaction } from "../../db/client";
import {
  conversations,
  disputeAttachments,
  disputeMessages,
  disputes,
  mediaObjects,
  users,
} from "../../db/schema";

export type DisputeRow = typeof disputes.$inferSelect;
export type DisputeMessageRow = typeof disputeMessages.$inferSelect & { senderName: string };
export type DisputeAttachmentRow = {
  messageId: string;
  mediaId: string;
  position: number;
  width: number;
  height: number;
  variants: (typeof mediaObjects.$inferSelect)["variants"];
};

export async function lockDispute(tx: Transaction, id: string): Promise<DisputeRow | undefined> {
  const [row] = await tx.select().from(disputes).where(eq(disputes.id, id)).limit(1).for("update");
  return row;
}

export async function findDispute(id: string, executor: DbExecutor = db): Promise<DisputeRow | undefined> {
  const [row] = await executor.select().from(disputes).where(eq(disputes.id, id)).limit(1);
  return row;
}

export async function findDisputeByOrder(
  orderId: string,
  executor: DbExecutor = db,
): Promise<DisputeRow | undefined> {
  const [row] = await executor.select().from(disputes).where(eq(disputes.orderId, orderId)).limit(1);
  return row;
}

export async function insertMessage(
  tx: Transaction,
  input: { disputeId: string; senderId: string; senderRole: DisputeSenderRole; body: string; at: Date },
): Promise<typeof disputeMessages.$inferSelect> {
  const [row] = await tx
    .insert(disputeMessages)
    .values({
      disputeId: input.disputeId,
      senderId: input.senderId,
      senderRole: input.senderRole,
      body: input.body,
      createdAt: input.at,
    })
    .returning();
  if (!row) throw new Error("dispute message insert failed");
  return row;
}

export async function insertAttachments(
  tx: Transaction,
  messageId: string,
  mediaIds: string[],
): Promise<void> {
  if (mediaIds.length === 0) return;
  await tx
    .insert(disputeAttachments)
    .values(mediaIds.map((mediaId, position) => ({ disputeMessageId: messageId, mediaId, position })));
}

export async function listMessages(disputeId: string): Promise<DisputeMessageRow[]> {
  const rows = await db
    .select({ message: disputeMessages, senderName: users.name })
    .from(disputeMessages)
    .innerJoin(users, eq(users.id, disputeMessages.senderId))
    .where(eq(disputeMessages.disputeId, disputeId))
    .orderBy(asc(disputeMessages.createdAt), asc(disputeMessages.id));
  return rows.map((row) => ({ ...row.message, senderName: row.senderName }));
}

export async function attachmentsFor(messageIds: string[]): Promise<DisputeAttachmentRow[]> {
  if (messageIds.length === 0) return [];
  return db
    .select({
      messageId: disputeAttachments.disputeMessageId,
      mediaId: disputeAttachments.mediaId,
      position: disputeAttachments.position,
      width: mediaObjects.width,
      height: mediaObjects.height,
      variants: mediaObjects.variants,
    })
    .from(disputeAttachments)
    .innerJoin(mediaObjects, eq(mediaObjects.id, disputeAttachments.mediaId))
    .where(inArray(disputeAttachments.disputeMessageId, messageIds))
    .orderBy(disputeAttachments.disputeMessageId, disputeAttachments.position);
}

export type DisputeViewRow = {
  id: string;
  order_id: string;
  order_number: string;
  order_status: string;
  product_id: string;
  product_title: string;
  item_price: string;
  shipping_cost: string;
  total_amount: string;
  platform_fee_amount: string;
  courier_code: string | null;
  courier_name: string | null;
  tracking_number: string | null;
  buyer_id: string;
  buyer_name: string;
  buyer_username: string | null;
  seller_id: string;
  seller_name: string;
  seller_username: string | null;
  reason: string;
  description: string;
  status: DisputeStatus;
  seller_response_due_at: string;
  seller_responded_at: string | null;
  resolution: string | null;
  refund_amount: string | null;
  resolution_note: string | null;
  resolved_at: string | null;
  return_courier_code: string | null;
  return_courier_name: string | null;
  return_tracking_number: string | null;
  return_shipped_at: string | null;
  return_received_at: string | null;
  return_ship_due_at: string | null;
  return_confirm_due_at: string | null;
  created_at: string;
};

const disputeViewSelect = sql`
  select d.id, d.order_id, o.order_number, o.status as order_status, o.product_id,
    o.product_snapshot->>'title' as product_title, o.item_price, o.shipping_cost, o.total_amount,
    o.platform_fee_amount, o.courier_code, o.courier_name, o.tracking_number,
    o.buyer_id, b.name as buyer_name, b.username as buyer_username,
    o.seller_id, s.name as seller_name, s.username as seller_username,
    d.reason, d.description, d.status, d.seller_response_due_at, d.seller_responded_at, d.resolution,
    d.refund_amount, d.resolution_note, d.resolved_at, d.return_courier_code, d.return_courier_name,
    d.return_tracking_number, d.return_shipped_at, d.return_received_at, d.return_ship_due_at,
    d.return_confirm_due_at, d.created_at
  from disputes d
  join orders o on o.id = d.order_id
  join users b on b.id = o.buyer_id
  join users s on s.id = o.seller_id
`;

export async function findDisputeView(id: string): Promise<DisputeViewRow | undefined> {
  const rows = (await db.execute(
    sql`${disputeViewSelect} where d.id = ${id}`,
  )) as unknown as DisputeViewRow[];
  return rows[0];
}

export async function listDisputeViews(
  status: DisputeStatus | undefined,
  page: number,
  limit: number,
): Promise<{ rows: DisputeViewRow[]; total: number }> {
  const filter = status ? sql`where d.status = ${status}` : sql``;
  const order = status ? sql`d.created_at asc` : sql`d.created_at desc`;
  const rows = (await db.execute(sql`
    ${disputeViewSelect} ${filter} order by ${order}, d.id limit ${limit} offset ${(page - 1) * limit}
  `)) as unknown as DisputeViewRow[];
  const totals = (await db.execute(
    sql`select count(*)::int as total from disputes d ${filter}`,
  )) as unknown as Array<{ total: number }>;
  return { rows, total: totals[0]?.total ?? 0 };
}

export async function findOrderConversationId(productId: string, buyerId: string): Promise<string | null> {
  const [row] = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(and(eq(conversations.productId, productId), eq(conversations.buyerId, buyerId)))
    .limit(1);
  return row?.id ?? null;
}

export async function dueSellerResponses(at: Date, limit = 100): Promise<Array<{ id: string }>> {
  return db
    .select({ id: disputes.id })
    .from(disputes)
    .where(and(eq(disputes.status, "awaiting_seller_response"), lte(disputes.sellerResponseDueAt, at)))
    .limit(limit);
}
