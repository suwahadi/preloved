import { sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import {
  check,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { mediaObjects } from "./catalog";
import { createdAt, id, money, timestamptz } from "./columns";
import { messageTypeEnum, offerStatusEnum } from "./enums";
import { products } from "./products";

export const conversations = pgTable(
  "conversations",
  {
    id: id(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    buyerId: uuid("buyer_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    sellerId: uuid("seller_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    lastMessageAt: timestamptz("last_message_at"),
    lastMessagePreview: varchar("last_message_preview", { length: 120 }),
    buyerLastReadAt: timestamptz("buyer_last_read_at"),
    sellerLastReadAt: timestamptz("seller_last_read_at"),
    lastDigestSentAt: timestamptz("last_digest_sent_at"),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("conversations_product_buyer_seller_unique").on(
      table.productId,
      table.buyerId,
      table.sellerId,
    ),
    index("conversations_buyer_last_idx").on(table.buyerId, table.lastMessageAt.desc()),
    index("conversations_seller_last_idx").on(table.sellerId, table.lastMessageAt.desc()),
    check("conversations_not_self", sql`${table.buyerId} <> ${table.sellerId}`),
  ],
);

export const priceOffers = pgTable(
  "price_offers",
  {
    id: id(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "restrict" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "restrict" }),
    buyerId: uuid("buyer_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    sellerId: uuid("seller_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    offeredBy: uuid("offered_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    parentOfferId: uuid("parent_offer_id").references((): AnyPgColumn => priceOffers.id, {
      onDelete: "restrict",
    }),
    counterRound: integer("counter_round").notNull().default(0),
    amount: money("amount").notNull(),
    status: offerStatusEnum("status").notNull().default("pending"),
    expiresAt: timestamptz("expires_at").notNull(),
    respondedAt: timestamptz("responded_at"),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("price_offers_one_pending_per_conversation")
      .on(table.conversationId)
      .where(sql`${table.status} = 'pending'`),
    index("price_offers_product_status_idx").on(table.productId, table.status),
    index("price_offers_buyer_product_created_idx").on(table.buyerId, table.productId, table.createdAt),
    index("price_offers_status_expires_idx").on(table.status, table.expiresAt),
    check("price_offers_amount_positive", sql`${table.amount} > 0`),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: id(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    senderId: uuid("sender_id").references(() => users.id, { onDelete: "restrict" }),
    type: messageTypeEnum("type").notNull(),
    body: text("body"),
    offerId: uuid("offer_id").references(() => priceOffers.id, { onDelete: "restrict" }),
    createdAt: createdAt(),
  },
  (table) => [
    index("messages_conversation_created_idx").on(table.conversationId, table.createdAt.desc(), table.id),
  ],
);

export const messageAttachments = pgTable(
  "message_attachments",
  {
    messageId: uuid("message_id")
      .notNull()
      .references(() => messages.id, { onDelete: "cascade" }),
    mediaId: uuid("media_id")
      .notNull()
      .references(() => mediaObjects.id, { onDelete: "restrict" }),
    position: integer("position").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.messageId, table.position] }),
    uniqueIndex("message_attachments_media_unique").on(table.mediaId),
  ],
);
