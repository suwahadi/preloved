import { toWibIso, toWibIsoOrNull } from "@preloved/shared";
import { avatarUrl, privateMediaUrl, publicMediaUrl } from "../../lib/media/urls";
import { now } from "../../lib/time/clock";
import type { AttachmentRow, ConversationRow, MessageRow, OfferRow } from "./repository";
import type { ConversationSummary, Message, MessageAttachment, Offer } from "./schemas";

export function viewerRole(row: { buyer_id: string }, viewerId: string): "buying" | "selling" {
  return row.buyer_id === viewerId ? "buying" : "selling";
}

export function presentOffer(row: OfferRow, viewerId: string, maxCounterRounds: number): Offer {
  const isParty = viewerId === row.buyerId || viewerId === row.sellerId;
  const canRespond =
    isParty &&
    row.status === "pending" &&
    row.offeredBy !== viewerId &&
    row.expiresAt.getTime() > now().getTime();
  return {
    id: row.id,
    conversation_id: row.conversationId,
    product_id: row.productId,
    offered_by: row.offeredBy,
    offered_by_role: row.offeredBy === row.buyerId ? "buyer" : "seller",
    parent_offer_id: row.parentOfferId,
    counter_round: row.counterRound,
    amount: row.amount,
    status: row.status,
    expires_at: toWibIso(row.expiresAt),
    responded_at: toWibIsoOrNull(row.respondedAt),
    created_at: toWibIso(row.createdAt),
    can_respond: canRespond,
    can_counter: canRespond && row.counterRound < maxCounterRounds,
  };
}

export function presentAttachment(row: AttachmentRow): MessageAttachment {
  return {
    media_id: row.mediaId,
    position: row.position,
    width: row.variants.thumb.w,
    height: row.variants.thumb.h,
    thumb_url: privateMediaUrl(row.mediaId, "thumb"),
    medium_url: privateMediaUrl(row.mediaId, "medium"),
    large_url: privateMediaUrl(row.mediaId, "large"),
  };
}

export function presentMessage(row: MessageRow, attachments: AttachmentRow[], offer: Offer | null): Message {
  return {
    id: row.id,
    conversation_id: row.conversationId,
    sender_id: row.senderId,
    type: row.type,
    body: row.body,
    offer,
    attachments: attachments.map(presentAttachment),
    created_at: toWibIso(row.createdAt),
  };
}

export function presentSummary(row: ConversationRow, viewerId: string): ConversationSummary {
  const role = viewerRole(row, viewerId);
  const counterpartIsBuyer = role === "selling";
  const counterpartId = counterpartIsBuyer ? row.buyer_id : row.seller_id;
  const counterpartStatus = counterpartIsBuyer ? row.buyer_status : row.seller_status;
  const deleted = counterpartStatus === "deleted";
  return {
    id: row.id,
    role,
    product: {
      id: row.product_id,
      slug: row.product_slug,
      title: row.product_title,
      price: Number(row.product_price),
      status: row.product_status,
      thumb_url: row.product_thumb_prefix ? publicMediaUrl(row.product_thumb_prefix, "thumb") : null,
    },
    counterpart: {
      id: counterpartId,
      name: deleted ? "Pengguna dihapus" : counterpartIsBuyer ? row.buyer_name : row.seller_name,
      username: deleted ? null : counterpartIsBuyer ? row.buyer_username : row.seller_username,
      avatar_url: deleted
        ? null
        : avatarUrl(
            counterpartId,
            counterpartIsBuyer ? row.buyer_avatar_media_id : row.seller_avatar_media_id,
          ),
    },
    last_message_at: toWibIsoOrNull(row.last_message_at),
    last_message_preview: row.last_message_preview,
    unread_count: Number(row.unread_count),
  };
}
