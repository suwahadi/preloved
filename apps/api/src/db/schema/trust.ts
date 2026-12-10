import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { mediaObjects } from "./catalog";
import { createdAt, id, inet, money, timestamptz, updatedAt } from "./columns";
import {
  disputeReasonEnum,
  disputeResolutionEnum,
  disputeSenderRoleEnum,
  disputeStatusEnum,
  emailStatusEnum,
  reportReasonEnum,
  reportStatusEnum,
  reportTargetTypeEnum,
  reviewStatusEnum,
} from "./enums";
import { orders } from "./orders";

export const disputes = pgTable(
  "disputes",
  {
    id: id(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    openedBy: uuid("opened_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    reason: disputeReasonEnum("reason").notNull(),
    description: text("description").notNull(),
    status: disputeStatusEnum("status").notNull().default("awaiting_seller_response"),
    sellerResponseDueAt: timestamptz("seller_response_due_at").notNull(),
    sellerRespondedAt: timestamptz("seller_responded_at"),
    resolution: disputeResolutionEnum("resolution"),
    refundAmount: money("refund_amount"),
    resolutionNote: text("resolution_note"),
    returnCourierCode: varchar("return_courier_code", { length: 20 }),
    returnCourierName: varchar("return_courier_name", { length: 60 }),
    returnTrackingNumber: varchar("return_tracking_number", { length: 40 }),
    returnShippedAt: timestamptz("return_shipped_at"),
    returnReceivedAt: timestamptz("return_received_at"),
    returnShipDueAt: timestamptz("return_ship_due_at"),
    returnConfirmDueAt: timestamptz("return_confirm_due_at"),
    resolvedBy: uuid("resolved_by").references(() => users.id, { onDelete: "restrict" }),
    resolvedAt: timestamptz("resolved_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("disputes_order_unique").on(table.orderId),
    index("disputes_status_created_idx").on(table.status, table.createdAt),
  ],
);

export const disputeMessages = pgTable(
  "dispute_messages",
  {
    id: id(),
    disputeId: uuid("dispute_id")
      .notNull()
      .references(() => disputes.id, { onDelete: "restrict" }),
    senderId: uuid("sender_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    senderRole: disputeSenderRoleEnum("sender_role").notNull(),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (table) => [index("dispute_messages_dispute_created_idx").on(table.disputeId, table.createdAt)],
);

export const disputeAttachments = pgTable(
  "dispute_attachments",
  {
    disputeMessageId: uuid("dispute_message_id")
      .notNull()
      .references(() => disputeMessages.id, { onDelete: "cascade" }),
    mediaId: uuid("media_id")
      .notNull()
      .references(() => mediaObjects.id, { onDelete: "restrict" }),
    position: integer("position").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.disputeMessageId, table.position] }),
    uniqueIndex("dispute_attachments_media_unique").on(table.mediaId),
  ],
);

export const reviews = pgTable(
  "reviews",
  {
    id: id(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    reviewerId: uuid("reviewer_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    sellerId: uuid("seller_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    rating: smallint("rating").notNull(),
    comment: varchar("comment", { length: 1000 }),
    status: reviewStatusEnum("status").notNull().default("visible"),
    hiddenReason: text("hidden_reason"),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("reviews_order_unique").on(table.orderId),
    index("reviews_seller_status_created_idx").on(table.sellerId, table.status, table.createdAt.desc()),
    check("reviews_rating_range", sql`${table.rating} between 1 and 5`),
  ],
);

export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: varchar("type", { length: 50 }).notNull(),
    title: varchar("title", { length: 120 }).notNull(),
    body: varchar("body", { length: 300 }).notNull(),
    data: jsonb("data").$type<Record<string, unknown>>(),
    readAt: timestamptz("read_at"),
    createdAt: createdAt(),
  },
  (table) => [
    index("notifications_user_created_idx").on(table.userId, table.createdAt.desc(), table.id),
    index("notifications_user_read_idx").on(table.userId, table.readAt),
  ],
);

export const outboxEffects = pgTable(
  "outbox_effects",
  {
    id: id(),
    kind: varchar("kind", { length: 30 }).notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    attempts: integer("attempts").notNull().default(0),
    lastError: text("last_error"),
    availableAt: timestamptz("available_at").notNull().defaultNow(),
    processedAt: timestamptz("processed_at"),
    failedAt: timestamptz("failed_at"),
    createdAt: createdAt(),
  },
  (table) => [
    index("outbox_effects_pending_idx")
      .on(table.availableAt)
      .where(sql`${table.processedAt} is null and ${table.failedAt} is null`),
    index("outbox_effects_processed_idx").on(table.processedAt),
  ],
);

export const emailLogs = pgTable(
  "email_logs",
  {
    id: id(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    template: varchar("template", { length: 60 }).notNull(),
    toEmailHash: varchar("to_email_hash", { length: 64 }).notNull(),
    providerMessageId: varchar("provider_message_id", { length: 200 }),
    status: emailStatusEnum("status").notNull().default("queued"),
    error: text("error"),
    createdAt: createdAt(),
  },
  (table) => [index("email_logs_created_idx").on(table.createdAt)],
);

export const reports = pgTable(
  "reports",
  {
    id: id(),
    reporterId: uuid("reporter_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    targetType: reportTargetTypeEnum("target_type").notNull(),
    targetId: uuid("target_id").notNull(),
    reason: reportReasonEnum("reason").notNull(),
    note: varchar("note", { length: 1000 }),
    context: jsonb("context").$type<Record<string, unknown>>(),
    status: reportStatusEnum("status").notNull().default("open"),
    handledBy: uuid("handled_by").references(() => users.id, { onDelete: "restrict" }),
    handledAt: timestamptz("handled_at"),
    actionNote: text("action_note"),
    createdAt: createdAt(),
  },
  (table) => [
    index("reports_status_created_idx").on(table.status, table.createdAt),
    index("reports_target_idx").on(table.targetType, table.targetId),
  ],
);

export const adminAuditLogs = pgTable(
  "admin_audit_logs",
  {
    id: id(),
    adminId: uuid("admin_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    action: varchar("action", { length: 60 }).notNull(),
    targetType: varchar("target_type", { length: 30 }).notNull(),
    targetId: varchar("target_id", { length: 60 }),
    before: jsonb("before").$type<unknown>(),
    after: jsonb("after").$type<unknown>(),
    reason: text("reason"),
    ipAddress: inet("ip_address"),
    userAgent: varchar("user_agent", { length: 500 }),
    createdAt: createdAt(),
  },
  (table) => [
    index("admin_audit_logs_created_idx").on(table.createdAt.desc()),
    index("admin_audit_logs_admin_idx").on(table.adminId, table.createdAt.desc()),
    index("admin_audit_logs_target_idx").on(table.targetType, table.targetId),
  ],
);

export const idempotencyKeys = pgTable(
  "idempotency_keys",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    scope: varchar("scope", { length: 60 }).notNull(),
    key: varchar("key", { length: 100 }).notNull(),
    requestHash: varchar("request_hash", { length: 64 }).notNull(),
    responseStatus: integer("response_status"),
    responseBody: jsonb("response_body").$type<unknown>(),
    createdAt: createdAt(),
    expiresAt: timestamptz("expires_at").notNull(),
  },
  (table) => [
    uniqueIndex("idempotency_keys_user_scope_key_unique").on(table.userId, table.scope, table.key),
    index("idempotency_keys_expires_idx").on(table.expiresAt),
  ],
);
