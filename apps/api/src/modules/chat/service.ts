import { toWibIso } from "@preloved/shared";
import { sql } from "drizzle-orm";
import { db } from "../../db/client";
import { mediaObjects } from "../../db/schema";
import { AppError, notFound } from "../../lib/errors";
import { publishEvent } from "../../lib/events/hub";
import { decodeCursor, encodeCursor, offsetMeta } from "../../lib/openapi";
import { enforceRateLimit, MINUTE } from "../../lib/rate-limit";
import { now } from "../../lib/time/clock";
import type { SessionUser } from "../../types";
import * as blocks from "../blocks/repository";
import { discardStoredMedia, enforceUploadRate, type StoredMedia, storeImage } from "../media/service";
import { sellerOnVacation } from "../products/cards";
import { getSettings } from "../settings/service";
import { minimumOfferAmount } from "./offer-rules";
import { presentMessage, presentOffer, presentSummary, viewerRole } from "./presenter";
import * as repository from "./repository";
import type { ConversationDetail, ConversationSummary, InboxQuery, Message } from "./schemas";

const SOLD_CHAT_WINDOW_MS = 30 * 24 * 60 * 60_000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type ClosedReason = ConversationDetail["closed_reason"];
type Participants = { id: string; buyer_id: string; seller_id: string };

export function chatKeyPrefix(conversationId: string) {
  return (mediaId: string) => `chat/${conversationId}/${mediaId}`;
}

export async function loadParticipantConversation(
  userId: string,
  conversationId: string,
): Promise<repository.ConversationRow> {
  const row = await repository.findConversationForUser(conversationId, userId);
  if (!row) throw notFound();
  return row;
}

export function closedReason(
  row: repository.ConversationRow,
  viewerId: string,
  blocked: boolean,
): ClosedReason {
  if (blocked) return "blocked";
  const counterpartStatus = viewerRole(row, viewerId) === "buying" ? row.seller_status : row.buyer_status;
  if (counterpartStatus !== "active") return "user_inactive";
  if (
    row.product_status === "sold" &&
    row.product_sold_at &&
    now().getTime() - new Date(row.product_sold_at).getTime() > SOLD_CHAT_WINDOW_MS
  ) {
    return "sold_long_ago";
  }
  return null;
}

export async function assertCanSend(row: repository.ConversationRow, userId: string): Promise<void> {
  const blocked = await blocks.isBlockedBetween(row.buyer_id, row.seller_id);
  const reason = closedReason(row, userId, blocked);
  if (reason === "blocked") throw new AppError("USER_BLOCKED", 403);
  if (reason) throw new AppError("CONVERSATION_CLOSED", 409);
}

export async function buildMessages(rows: repository.MessageRow[], viewerId: string): Promise<Message[]> {
  const settings = await getSettings();
  const attachments = await repository.attachmentsFor(rows.map((row) => row.id));
  const offerIds = rows.map((row) => row.offerId).filter((id): id is string => Boolean(id));
  const offers = new Map((await repository.offersByIds(offerIds)).map((offer) => [offer.id, offer]));
  return rows.map((row) => {
    const offer = row.offerId ? offers.get(row.offerId) : undefined;
    return presentMessage(
      row,
      attachments.filter((attachment) => attachment.messageId === row.id),
      offer ? presentOffer(offer, viewerId, settings.max_counter_rounds) : null,
    );
  });
}

export async function publishMessages(conversation: Participants, messageRows: repository.MessageRow[]) {
  for (const userId of [conversation.buyer_id, conversation.seller_id]) {
    const presented = await buildMessages(messageRows, userId);
    for (const message of presented) {
      publishEvent([userId], "message.created", { conversation_id: conversation.id, message });
    }
  }
}

export async function listInbox(
  userId: string,
  query: InboxQuery,
): Promise<{ data: ConversationSummary[]; meta: ReturnType<typeof offsetMeta> }> {
  const { rows, total } = await repository.listInbox(userId, query.role, query.page, query.limit);
  return {
    data: rows.map((row) => presentSummary(row, userId)),
    meta: offsetMeta(query.page, query.limit, total),
  };
}

export async function unreadConversations(userId: string): Promise<{ conversations: number }> {
  return { conversations: await repository.countUnreadConversations(userId) };
}

export async function getDetail(userId: string, conversationId: string): Promise<ConversationDetail> {
  const row = await loadParticipantConversation(userId, conversationId);
  const settings = await getSettings();
  const direction = await blocks.blockDirection(
    userId,
    viewerRole(row, userId) === "buying" ? row.seller_id : row.buyer_id,
  );
  const blocked = direction.blocked_by_me || direction.blocked_me;
  const reason = closedReason(row, userId, blocked);
  const offer = await repository.latestOpenOffer(row.id);
  const price = Number(row.product_price);
  const minOfferPrice = row.product_min_offer_price === null ? null : Number(row.product_min_offer_price);
  const role = viewerRole(row, userId);
  const onVacation = sellerOnVacation(row.seller_vacation_starts_at, row.seller_vacation_ends_at);
  const canOffer =
    role === "buying" &&
    !reason &&
    row.product_is_negotiable &&
    row.product_status === "active" &&
    !onVacation &&
    offer?.status !== "pending";
  return {
    ...presentSummary(row, userId),
    active_offer: offer ? presentOffer(offer, userId, settings.max_counter_rounds) : null,
    counterpart_last_read_at:
      role === "buying"
        ? row.seller_last_read_at
          ? toWibIso(row.seller_last_read_at)
          : null
        : row.buyer_last_read_at
          ? toWibIso(row.buyer_last_read_at)
          : null,
    can_send: reason === null,
    closed_reason: reason,
    blocked_by_me: direction.blocked_by_me,
    offer_rules: {
      negotiable: row.product_is_negotiable,
      can_offer: canOffer,
      min_amount: minimumOfferAmount(price, settings.min_offer_percent, minOfferPrice),
      max_amount: Math.max(price - 1, 0),
      max_counter_rounds: settings.max_counter_rounds,
    },
  };
}

export async function findChatProduct(productId: string) {
  const rows = (await db.execute(sql`
    select p.id, p.seller_id, p.status, p.price, p.is_negotiable, p.min_offer_price, p.title, p.slug,
      u.status as seller_status, u.vacation_starts_at, u.vacation_ends_at
    from products p join users u on u.id = p.seller_id
    where p.id = ${productId} and p.published_at is not null
  `)) as unknown as Array<{
    id: string;
    seller_id: string;
    status: string;
    price: string | number;
    is_negotiable: boolean;
    min_offer_price: string | number | null;
    title: string;
    slug: string;
    seller_status: string;
    vacation_starts_at: string | null;
    vacation_ends_at: string | null;
  }>;
  return rows[0];
}

async function hasOrderFor(buyerId: string, productId: string, sellerId: string): Promise<boolean> {
  const rows = (await db.execute(sql`
    select 1 from orders
    where product_id = ${productId} and buyer_id = ${buyerId} and seller_id = ${sellerId}
    limit 1
  `)) as unknown as Array<unknown>;
  return rows.length > 0;
}

export async function createConversation(user: SessionUser, productId: string): Promise<ConversationDetail> {
  const product = await findChatProduct(productId);
  if (!product) throw notFound();
  if (product.seller_id === user.id) throw new AppError("CANNOT_CHAT_OWN_PRODUCT", 422);
  const existing = (await db.execute(sql`
    select id from conversations
    where product_id = ${product.id} and buyer_id = ${user.id} and seller_id = ${product.seller_id}
  `)) as unknown as Array<{ id: string }>;
  if (existing[0]) return getDetail(user.id, existing[0].id);
  const available = ["active", "reserved"].includes(product.status);
  if (!available && !(await hasOrderFor(user.id, product.id, product.seller_id))) {
    throw new AppError("PRODUCT_NOT_AVAILABLE", 409);
  }
  if (product.seller_status !== "active") throw new AppError("SELLER_SUSPENDED", 409);
  if (await blocks.isBlockedBetween(user.id, product.seller_id)) throw new AppError("USER_BLOCKED", 403);
  const conversation = await repository.findOrCreateConversation(db, product.id, user.id, product.seller_id);
  return getDetail(user.id, conversation.id);
}

export async function openOrderConversation(
  user: SessionUser,
  orderNumber: string,
): Promise<ConversationDetail> {
  const rows = (await db.execute(sql`
    select product_id, buyer_id, seller_id from orders where order_number = ${orderNumber}
  `)) as unknown as Array<{ product_id: string; buyer_id: string; seller_id: string }>;
  const order = rows[0];
  if (!order || (order.buyer_id !== user.id && order.seller_id !== user.id)) throw notFound();
  const existing = (await db.execute(sql`
    select id from conversations
    where product_id = ${order.product_id} and buyer_id = ${order.buyer_id} and seller_id = ${order.seller_id}
  `)) as unknown as Array<{ id: string }>;
  if (existing[0]) return getDetail(user.id, existing[0].id);
  if (await blocks.isBlockedBetween(order.buyer_id, order.seller_id)) throw new AppError("USER_BLOCKED", 403);
  const conversation = await repository.findOrCreateConversation(
    db,
    order.product_id,
    order.buyer_id,
    order.seller_id,
  );
  return getDetail(user.id, conversation.id);
}

export async function listMessages(
  userId: string,
  conversationId: string,
  cursor: string | undefined,
  limit: number,
): Promise<{ data: Message[]; meta: { next_cursor: string | null; limit: number } }> {
  await loadParticipantConversation(userId, conversationId);
  const decoded = decodeCursor<{ t: string; i: string }>(cursor);
  const before =
    decoded &&
    typeof decoded.i === "string" &&
    UUID_PATTERN.test(decoded.i) &&
    typeof decoded.t === "string" &&
    !Number.isNaN(Date.parse(decoded.t))
      ? { createdAt: decoded.t, id: decoded.i }
      : null;
  const rows = await repository.listMessages(conversationId, before, limit + 1);
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  const nextCursor =
    rows.length > limit && last ? encodeCursor({ t: last.createdAt.toISOString(), i: last.id }) : null;
  return { data: await buildMessages(page, userId), meta: { next_cursor: nextCursor, limit } };
}

function enforceMessageRate(userId: string): void {
  enforceRateLimit("chat-message", userId, 30, MINUTE);
}

export async function sendText(user: SessionUser, conversationId: string, body: string): Promise<Message> {
  const row = await loadParticipantConversation(user.id, conversationId);
  await assertCanSend(row, user.id);
  enforceMessageRate(user.id);
  const message = await db.transaction(async (tx) => {
    await repository.lockConversation(tx, row.id);
    return repository.insertMessage(tx, {
      conversationId: row.id,
      senderId: user.id,
      type: "text",
      body,
      preview: body.replace(/\s+/g, " "),
      at: now(),
    });
  });
  await publishMessages(row, [message]);
  const [presented] = await buildMessages([message], user.id);
  if (!presented) throw new Error("message presentation failed");
  return presented;
}

export async function sendImages(
  user: SessionUser,
  conversationId: string,
  files: Uint8Array[],
): Promise<Message> {
  const row = await loadParticipantConversation(user.id, conversationId);
  await assertCanSend(row, user.id);
  enforceMessageRate(user.id);
  enforceUploadRate(user.id, files.length);
  const stored: StoredMedia[] = [];
  let message: repository.MessageRow;
  try {
    for (const bytes of files) {
      stored.push(
        await storeImage({
          bytes,
          bucket: "private",
          purpose: "chat",
          uploadedBy: user.id,
          keyPrefix: chatKeyPrefix(row.id),
        }),
      );
    }
    message = await db.transaction(async (tx) => {
      await repository.lockConversation(tx, row.id);
      await tx.insert(mediaObjects).values(stored);
      const inserted = await repository.insertMessage(tx, {
        conversationId: row.id,
        senderId: user.id,
        type: "image",
        preview: stored.length > 1 ? `Mengirim ${stored.length} foto` : "Mengirim foto",
        at: now(),
      });
      await repository.insertAttachments(
        tx,
        inserted.id,
        stored.map((media) => media.id),
      );
      return inserted;
    });
  } catch (error) {
    await Promise.all(stored.map((media) => discardStoredMedia(media)));
    throw error;
  }
  await publishMessages(row, [message]);
  const [presented] = await buildMessages([message], user.id);
  if (!presented) throw new Error("message presentation failed");
  return presented;
}

export async function markRead(
  userId: string,
  conversationId: string,
): Promise<{ conversation_id: string; read_at: string }> {
  const row = await loadParticipantConversation(userId, conversationId);
  const at = now();
  await repository.markConversationRead(row.id, userId, at);
  const counterpart = viewerRole(row, userId) === "buying" ? row.seller_id : row.buyer_id;
  const readAt = toWibIso(at);
  publishEvent([counterpart], "message.read", {
    conversation_id: row.id,
    reader_id: userId,
    read_at: readAt,
  });
  publishEvent([userId], "conversation.updated", { conversation_id: row.id, unread_count: 0 });
  return { conversation_id: row.id, read_at: readAt };
}
