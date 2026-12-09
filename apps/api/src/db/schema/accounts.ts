import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { createdAt, id, inet, timestamptz, updatedAt } from "./columns";
import { legalDocumentTypeEnum, userRoleEnum, userStatusEnum, userTokenTypeEnum } from "./enums";

export const users = pgTable(
  "users",
  {
    id: id(),
    email: varchar("email", { length: 255 }).notNull(),
    emailVerifiedAt: timestamptz("email_verified_at"),
    passwordHash: text("password_hash"),
    name: varchar("name", { length: 120 }).notNull(),
    username: varchar("username", { length: 30 }),
    phone: varchar("phone", { length: 20 }),
    avatarMediaId: uuid("avatar_media_id"),
    bio: varchar("bio", { length: 500 }),
    role: userRoleEnum("role").notNull().default("user"),
    status: userStatusEnum("status").notNull().default("active"),
    suspendedReason: text("suspended_reason"),
    ageConfirmedAt: timestamptz("age_confirmed_at"),
    vacationStartsAt: timestamptz("vacation_starts_at"),
    vacationEndsAt: timestamptz("vacation_ends_at"),
    emailOffersEnabled: boolean("email_offers_enabled").notNull().default(true),
    emailChatEnabled: boolean("email_chat_enabled").notNull().default(true),
    lastLoginAt: timestamptz("last_login_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("users_email_lower_unique").on(sql`lower(${table.email})`),
    uniqueIndex("users_username_unique").on(table.username).where(sql`${table.username} is not null`),
    check("users_username_format", sql`${table.username} is null or ${table.username} ~ '^[a-z0-9_]{3,30}$'`),
    check(
      "users_vacation_range",
      sql`${table.vacationEndsAt} is null or ${table.vacationStartsAt} is null or ${table.vacationEndsAt} > ${table.vacationStartsAt}`,
    ),
    index("users_status_created_idx").on(table.status, table.createdAt),
  ],
);

export const oauthAccounts = pgTable(
  "oauth_accounts",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: varchar("provider", { length: 20 }).notNull(),
    providerUserId: varchar("provider_user_id", { length: 255 }).notNull(),
    email: varchar("email", { length: 255 }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("oauth_accounts_provider_user_unique").on(table.provider, table.providerUserId),
    index("oauth_accounts_user_idx").on(table.userId),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    deviceId: uuid("device_id").notNull(),
    userAgent: varchar("user_agent", { length: 500 }),
    ipAddress: inet("ip_address"),
    expiresAt: timestamptz("expires_at").notNull(),
    lastSeenAt: timestamptz("last_seen_at").notNull().defaultNow(),
    revokedAt: timestamptz("revoked_at"),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("sessions_token_hash_unique").on(table.tokenHash),
    index("sessions_user_revoked_idx").on(table.userId, table.revokedAt),
    index("sessions_expires_idx").on(table.expiresAt),
  ],
);

export const userTokens = pgTable(
  "user_tokens",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: userTokenTypeEnum("type").notNull(),
    tokenHash: text("token_hash").notNull(),
    payload: jsonb("payload").$type<Record<string, string>>(),
    expiresAt: timestamptz("expires_at").notNull(),
    usedAt: timestamptz("used_at"),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("user_tokens_token_hash_unique").on(table.tokenHash),
    index("user_tokens_user_type_idx").on(table.userId, table.type),
    index("user_tokens_expires_idx").on(table.expiresAt),
  ],
);

export const legalDocuments = pgTable(
  "legal_documents",
  {
    id: id(),
    type: legalDocumentTypeEnum("type").notNull(),
    version: integer("version").notNull(),
    contentMd: text("content_md").notNull(),
    publishedAt: timestamptz("published_at").notNull().defaultNow(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  },
  (table) => [uniqueIndex("legal_documents_type_version_unique").on(table.type, table.version)],
);

export const userConsents = pgTable(
  "user_consents",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    documentId: uuid("document_id")
      .notNull()
      .references(() => legalDocuments.id, { onDelete: "restrict" }),
    acceptedAt: timestamptz("accepted_at").notNull().defaultNow(),
    ipAddress: inet("ip_address"),
  },
  (table) => [primaryKey({ columns: [table.userId, table.documentId] })],
);

export const userBlocks = pgTable(
  "user_blocks",
  {
    blockerId: uuid("blocker_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    blockedId: uuid("blocked_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.blockerId, table.blockedId] }),
    check("user_blocks_not_self", sql`${table.blockerId} <> ${table.blockedId}`),
    index("user_blocks_blocked_idx").on(table.blockedId),
  ],
);

export const userFollows = pgTable(
  "user_follows",
  {
    followerId: uuid("follower_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sellerId: uuid("seller_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.followerId, table.sellerId] }),
    check("user_follows_not_self", sql`${table.followerId} <> ${table.sellerId}`),
    index("user_follows_seller_idx").on(table.sellerId),
  ],
);
