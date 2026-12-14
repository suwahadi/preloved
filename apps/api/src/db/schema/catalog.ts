import type { AnyPgColumn } from "drizzle-orm/pg-core";
import {
  boolean,
  char,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { createdAt, id, updatedAt } from "./columns";
import { brandStatusEnum, mediaBucketEnum, mediaPurposeEnum, mediaStatusEnum, sizeGroupEnum } from "./enums";

export const categories = pgTable(
  "categories",
  {
    id: id(),
    parentId: uuid("parent_id").references((): AnyPgColumn => categories.id, { onDelete: "restrict" }),
    name: varchar("name", { length: 80 }).notNull(),
    slug: varchar("slug", { length: 100 }).notNull(),
    sizeGroup: sizeGroupEnum("size_group"),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    imageMediaId: uuid("image_media_id"),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("categories_slug_unique").on(table.slug),
    index("categories_parent_idx").on(table.parentId),
  ],
);

export const brands = pgTable(
  "brands",
  {
    id: id(),
    name: varchar("name", { length: 100 }).notNull(),
    normalizedName: varchar("normalized_name", { length: 100 }).notNull(),
    slug: varchar("slug", { length: 120 }).notNull(),
    status: brandStatusEnum("status").notNull().default("active"),
    mergedIntoId: uuid("merged_into_id").references((): AnyPgColumn => brands.id, { onDelete: "restrict" }),
    logoMediaId: uuid("logo_media_id"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("brands_normalized_name_unique").on(table.normalizedName),
    uniqueIndex("brands_slug_unique").on(table.slug),
    index("brands_status_idx").on(table.status),
  ],
);

export const styles = pgTable(
  "styles",
  {
    id: id(),
    name: varchar("name", { length: 60 }).notNull(),
    slug: varchar("slug", { length: 80 }).notNull(),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [uniqueIndex("styles_slug_unique").on(table.slug)],
);

export const sizes = pgTable(
  "sizes",
  {
    id: id(),
    sizeGroup: sizeGroupEnum("size_group").notNull(),
    label: varchar("label", { length: 30 }).notNull(),
    slug: varchar("slug", { length: 40 }).notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [uniqueIndex("sizes_group_slug_unique").on(table.sizeGroup, table.slug)],
);

export const colors = pgTable(
  "colors",
  {
    id: id(),
    name: varchar("name", { length: 40 }).notNull(),
    slug: varchar("slug", { length: 60 }).notNull(),
    hex: char("hex", { length: 7 }).notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (table) => [uniqueIndex("colors_slug_unique").on(table.slug)],
);

export const blockedKeywords = pgTable(
  "blocked_keywords",
  {
    id: id(),
    keyword: varchar("keyword", { length: 100 }).notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex("blocked_keywords_keyword_unique").on(table.keyword)],
);

export type MediaVariantInfo = { w: number; h: number; bytes: number };
export type MediaVariantsJson = Record<"thumb" | "medium" | "large", MediaVariantInfo>;

export const mediaObjects = pgTable(
  "media_objects",
  {
    id: uuid("id").primaryKey(),
    bucket: mediaBucketEnum("bucket").notNull(),
    purpose: mediaPurposeEnum("purpose").notNull(),
    keyPrefix: text("key_prefix").notNull(),
    variants: jsonb("variants").$type<MediaVariantsJson>().notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    uploadedBy: uuid("uploaded_by").references(() => users.id, { onDelete: "set null" }),
    status: mediaStatusEnum("status").notNull().default("active"),
    createdAt: createdAt(),
  },
  (table) => [
    index("media_objects_status_created_idx").on(table.status, table.createdAt),
    index("media_objects_purpose_created_idx").on(table.purpose, table.createdAt),
  ],
);

export const urlRedirects = pgTable(
  "url_redirects",
  {
    id: id(),
    fromPath: varchar("from_path", { length: 300 }).notNull(),
    toPath: varchar("to_path", { length: 300 }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex("url_redirects_from_unique").on(table.fromPath)],
);

export const heroSlides = pgTable(
  "hero_slides",
  {
    id: id(),
    heading: varchar("heading", { length: 80 }).notNull(),
    body: varchar("body", { length: 200 }),
    buttonLabel: varchar("button_label", { length: 30 }),
    buttonHref: varchar("button_href", { length: 300 }),
    imageMediaId: uuid("image_media_id"),
    isActive: boolean("is_active").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("hero_slides_active_sort_idx").on(table.isActive, table.sortOrder)],
);

export const platformSettings = pgTable("platform_settings", {
  key: varchar("key", { length: 60 }).primaryKey(),
  value: jsonb("value").$type<unknown>().notNull(),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: updatedAt(),
});
