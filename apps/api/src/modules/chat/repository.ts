import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { type DbExecutor, db } from "../../db/client";
import { conversations, mediaObjects, messageAttachments, messages, priceOffers } from "../../db/schema";

export type ConversationRow = {
  id: string;
  product_id: string;
  buyer_id: string;
  seller_id: string;
  last_message_at: string | null;
  last_message_preview: string | null;
  buyer_last_read_at: string | null;
  seller_last_read_at: string | null;
  product_slug: string;
  product_title: string;
  product_price: string | number;
  product_status: string;
  product_sold_at: string | null;
  product_is_negotiable: boolean;
  product_min_offer_price: string | number | null;
  product_thumb_prefix: string | null;
  buyer_name: string;
  buyer_username: string | null;
  buyer_avatar_media_id: string | null;
  buyer_status: string;
  seller_name: string;
  seller_username: string | null;
  seller_avatar_media_id: string | null;
  seller_status: string;
  seller_vacation_starts_at: string | null;
  seller_vacation_ends_at: string | null;
  unread_count: string | number;
};

export type OfferRow = typeof priceOffers.$inferSelect;
export type MessageRow = typeof messages.$inferSelect;
export type AttachmentRow = {
  messageId: string;
  mediaId: string;
  position: number;
  width: number;
  height: number;
  variants: (typeof mediaObjects.$inferSelect)["variants"];
};

function conversationSelect(viewerId: string) {
  return sql`
    select c.id, c.product_id, c.buyer_id, c.seller_id, c.last_message_at, c.last_message_preview,
      c.buyer_last_read_at, c.seller_last_read_at,
      p.slug as product_slug, p.title as product_title, p.price as product_price, p.status as product_status,
      p.sold_at as product_sold_at, p.is_negotiable as product_is_negotiable,
      p.min_offer_price as product_min_offer_price,
      (select mo.key_prefix from product_images pi join media_objects mo on mo.id = pi.media_id
        where pi.product_id = p.id order by pi.position limit 1) as product_thumb_prefix,
      b.name as buyer_name, b.username as buyer_username, b.avatar_media_id as buyer_avatar_media_id,
      b.status as buyer_status,
      s.name as seller_name, s.username as seller_username, s.avatar_media_id as seller_avatar_media_id,
      s.status as seller_status, s.vacation_starts_at as seller_vacation_starts_at,
      s.vacation_ends_at as seller_vacation_ends_at,
      (select count(*) from messages m
        where m.conversation_id = c.id
          and m.sender_id is distinct from ${viewerId}::uuid
          and m.created_at > coalesce(
            case when c.buyer_id = ${viewerId}::uuid then c.buyer_last_read_at else c.seller_last_read_at end,
            '-infinity'::timestamptz)) as unread_count
    from conversations c
    join products p on p.id = c.product_id
    join users b on b.id = c.buyer_id
    join users s on s.id = c.seller_id
  `;
}

export async function findConversationForUser(
  conversationId: string,
  userId: string,
  executor: DbExecutor = db,
): Promise<ConversationRow | undefined> {
  const rows = (await executor.execute(sql`
    ${conversationSelect(userId)}
    where c.id = ${conversationId} and (c.buyer_id = ${userId} or c.seller_id = ${userId})
  `)) as unknown as ConversationRow[];
  return rows[0];
}

export async function findConversationById(
  conversationId: string,
  executor: DbExecutor = db,
): Promise<{ id: string; buyer_id: string; seller_id: string; product_id: string } | undefined> {
  const [row] = await executor
    .select({
      id: conversations.id,
      buyer_id: conversations.buyerId,
      seller_id: conversations.sellerId,
      product_id: conversations.productId,
    })
    .from(conversations)
    .where(eq(conversations.id, conversationId))
    .limit(1);
  return row;
}

export async function lockConversation(executor: DbExecutor, conversationId: string): Promise<void> {
  await executor.execute(sql`select id from conversations where id = ${conversationId} for update`);
}

export async function findOrCreateConversation(
  executor: DbExecutor,
  productId: string,
  buyerId: string,
  sellerId: string,
): Promise<{ id: string; created: boolean }> {
  const inserted = (await executor.execute(sql`
    insert into conversations (id, product_id, buyer_id, seller_id)
    values (${Bun.randomUUIDv7()}, ${productId}, ${buyerId}, ${sellerId})
    on conflict (product_id, buyer_id, seller_id) do nothing
    returning id
  `)) as unknown as Array<{ id: string }>;
  if (inserted[0]) return { id: inserted[0].id, created: true };
  const [existing] = await executor
    .select({ id: conversations.id })
    .from(conversations)
    .where(
      and(
        eq(conversations.productId, productId),
        eq(conversations.buyerId, buyerId),
        eq(conversations.sellerId, sellerId),
      ),
    )
    .limit(1);
  if (!existing) throw new Error("conversation missing after upsert");
  return { id: existing.id, created: false };
}

export async function insertMessage(
  executor: DbExecutor,
  input: {
    conversationId: string;
    senderId: string | null;
    type: MessageRow["type"];
    body?: string | null;
    offerId?: string | null;
    preview: string;
    at: Date;
  },
): Promise<MessageRow> {
  const [message] = await executor
    .insert(messages)
    .values({
      conversationId: input.conversationId,
      senderId: input.senderId,
      type: input.type,
      body: input.body ?? null,
      offerId: input.offerId ?? null,
      createdAt: input.at,
    })
    .returning();
  if (!message) throw new Error("message insert failed");
  await executor.execute(sql`
    update conversations set
      last_message_at = ${input.at.toISOString()}::timestamptz,
      last_message_preview = ${input.preview.slice(0, 120)},
      buyer_last_read_at = case when buyer_id = ${input.senderId}::uuid
        then ${input.at.toISOString()}::timestamptz else buyer_last_read_at end,
      seller_last_read_at = case when seller_id = ${input.senderId}::uuid
        then ${input.at.toISOString()}::timestamptz else seller_last_read_at end
    where id = ${input.conversationId}
  `);
  return message;
}

export async function insertAttachments(
  executor: DbExecutor,
  messageId: string,
  mediaIds: string[],
): Promise<void> {
  if (mediaIds.length === 0) return;
  await executor
    .insert(messageAttachments)
    .values(mediaIds.map((mediaId, position) => ({ messageId, mediaId, position })));
}

export async function listInbox(
  userId: string,
  role: "buying" | "selling" | undefined,
  page: number,
  limit: number,
): Promise<{ rows: ConversationRow[]; total: number }> {
  const roleCondition =
    role === "buying"
      ? sql`c.buyer_id = ${userId}`
      : role === "selling"
        ? sql`c.seller_id = ${userId}`
        : sql`(c.buyer_id = ${userId} or c.seller_id = ${userId})`;
  const rows = (await db.execute(sql`
    ${conversationSelect(userId)}
    where ${roleCondition} and c.last_message_at is not null
    order by c.last_message_at desc, c.id desc
    limit ${limit} offset ${(page - 1) * limit}
  `)) as unknown as ConversationRow[];
  const totals = (await db.execute(sql`
    select count(*) as total from conversations c
    where ${roleCondition} and c.last_message_at is not null
  `)) as unknown as Array<{ total: string | number }>;
  return { rows, total: Number(totals[0]?.total ?? 0) };
}

export async function countUnreadConversations(userId: string): Promise<number> {
  const rows = (await db.execute(sql`
    select count(*) as total from conversations c
    where (c.buyer_id = ${userId} or c.seller_id = ${userId})
      and exists (
        select 1 from messages m
        where m.conversation_id = c.id
          and m.sender_id is distinct from ${userId}::uuid
          and m.created_at > coalesce(
            case when c.buyer_id = ${userId}::uuid then c.buyer_last_read_at else c.seller_last_read_at end,
            '-infinity'::timestamptz)
      )
  `)) as unknown as Array<{ total: string | number }>;
  return Number(rows[0]?.total ?? 0);
}

export async function listMessages(
  conversationId: string,
  before: { createdAt: string; id: string } | null,
  limit: number,
): Promise<MessageRow[]> {
  const cursorCondition = before
    ? sql`(${messages.createdAt}, ${messages.id}) < (${before.createdAt}::timestamptz, ${before.id}::uuid)`
    : undefined;
  return db
    .select()
    .from(messages)
    .where(and(eq(messages.conversationId, conversationId), cursorCondition))
    .orderBy(desc(messages.createdAt), desc(messages.id))
    .limit(limit);
}

export async function attachmentsFor(messageIds: string[]): Promise<AttachmentRow[]> {
  if (messageIds.length === 0) return [];
  return db
    .select({
      messageId: messageAttachments.messageId,
      mediaId: messageAttachments.mediaId,
      position: messageAttachments.position,
      width: mediaObjects.width,
      height: mediaObjects.height,
      variants: mediaObjects.variants,
    })
    .from(messageAttachments)
    .innerJoin(mediaObjects, eq(mediaObjects.id, messageAttachments.mediaId))
    .where(inArray(messageAttachments.messageId, messageIds))
    .orderBy(messageAttachments.messageId, messageAttachments.position);
}

export async function offersByIds(offerIds: string[], executor: DbExecutor = db): Promise<OfferRow[]> {
  if (offerIds.length === 0) return [];
  return executor.select().from(priceOffers).where(inArray(priceOffers.id, offerIds));
}

export async function latestOpenOffer(conversationId: string): Promise<OfferRow | undefined> {
  const [row] = await db
    .select()
    .from(priceOffers)
    .where(
      and(
        eq(priceOffers.conversationId, conversationId),
        inArray(priceOffers.status, ["pending", "accepted"]),
      ),
    )
    .orderBy(desc(priceOffers.createdAt))
    .limit(1);
  return row;
}

export async function markConversationRead(conversationId: string, userId: string, at: Date): Promise<void> {
  await db.execute(sql`
    update conversations set
      buyer_last_read_at = case when buyer_id = ${userId}::uuid
        then greatest(coalesce(buyer_last_read_at, '-infinity'::timestamptz), ${at.toISOString()}::timestamptz)
        else buyer_last_read_at end,
      seller_last_read_at = case when seller_id = ${userId}::uuid
        then greatest(coalesce(seller_last_read_at, '-infinity'::timestamptz), ${at.toISOString()}::timestamptz)
        else seller_last_read_at end
    where id = ${conversationId}
  `);
}
