import { sql } from "drizzle-orm";
import {
  boolean,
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
import { brands, categories, colors, mediaObjects, sizes, styles } from "./catalog";
import { createdAt, id, money, timestamptz, tsvector, updatedAt } from "./columns";
import { productConditionEnum, productGenderEnum, productStatusEnum } from "./enums";
import { cities, provinces } from "./locations";

export const products = pgTable(
  "products",
  {
    id: id(),
    sellerId: uuid("seller_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    brandId: uuid("brand_id")
      .notNull()
      .references(() => brands.id, { onDelete: "restrict" }),
    sizeId: uuid("size_id")
      .notNull()
      .references(() => sizes.id, { onDelete: "restrict" }),
    colorId: uuid("color_id")
      .notNull()
      .references(() => colors.id, { onDelete: "restrict" }),
    gender: productGenderEnum("gender").notNull(),
    title: varchar("title", { length: 180 }).notNull(),
    slug: varchar("slug", { length: 100 }).notNull(),
    description: text("description").notNull(),
    condition: productConditionEnum("condition").notNull(),
    price: money("price").notNull(),
    originalPrice: money("original_price"),
    shippingCost: money("shipping_cost").notNull().default(0),
    weightGrams: integer("weight_grams"),
    isNegotiable: boolean("is_negotiable").notNull().default(true),
    minOfferPrice: money("min_offer_price"),
    provinceCode: varchar("province_code", { length: 2 }).references(() => provinces.code),
    cityCode: varchar("city_code", { length: 5 }).references(() => cities.code),
    status: productStatusEnum("status").notNull().default("draft"),
    moderationReason: text("moderation_reason"),
    reservedUntil: timestamptz("reserved_until"),
    reservedOrderId: uuid("reserved_order_id"),
    viewCount: integer("view_count").notNull().default(0),
    favoriteCount: integer("favorite_count").notNull().default(0),
    popularityScore: integer("popularity_score").notNull().default(0),
    searchVector: tsvector("search_vector"),
    publishedAt: timestamptz("published_at"),
    soldAt: timestamptz("sold_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("products_slug_unique").on(table.slug),
    index("products_status_published_idx").on(table.status, table.publishedAt.desc(), table.id),
    index("products_seller_status_created_idx").on(table.sellerId, table.status, table.createdAt.desc()),
    index("products_category_status_published_idx").on(
      table.categoryId,
      table.status,
      table.publishedAt.desc(),
    ),
    index("products_brand_status_idx").on(table.brandId, table.status),
    index("products_size_idx").on(table.sizeId),
    index("products_color_idx").on(table.colorId),
    index("products_city_status_idx").on(table.cityCode, table.status),
    index("products_gender_status_idx").on(table.gender, table.status),
    index("products_public_published_idx")
      .on(table.publishedAt.desc().nullsFirst(), table.id.desc().nullsFirst())
      .where(sql`${table.status} in ('active', 'reserved') and ${table.publishedAt} is not null`),
    index("products_public_price_idx")
      .on(table.price, table.id)
      .where(sql`${table.status} in ('active', 'reserved') and ${table.publishedAt} is not null`),
    index("products_public_popularity_idx")
      .on(
        table.popularityScore.desc().nullsFirst(),
        table.publishedAt.desc().nullsFirst(),
        table.id.desc().nullsFirst(),
      )
      .where(sql`${table.status} in ('active', 'reserved') and ${table.publishedAt} is not null`),
    index("products_search_vector_idx").using("gin", table.searchVector),
    index("products_title_trgm_idx").using("gin", sql`${table.title} gin_trgm_ops`),
    check("products_price_range", sql`${table.price} between 1000 and 100000000`),
    check(
      "products_original_price_gt_price",
      sql`${table.originalPrice} is null or ${table.originalPrice} > ${table.price}`,
    ),
    check("products_shipping_range", sql`${table.shippingCost} between 0 and 500000`),
    check(
      "products_weight_range",
      sql`${table.weightGrams} is null or ${table.weightGrams} between 1 and 50000`,
    ),
    check(
      "products_min_offer_lt_price",
      sql`${table.minOfferPrice} is null or ${table.minOfferPrice} < ${table.price}`,
    ),
    check("products_favorite_count_nonneg", sql`${table.favoriteCount} >= 0`),
  ],
);

export const productImages = pgTable(
  "product_images",
  {
    id: id(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    mediaId: uuid("media_id")
      .notNull()
      .references(() => mediaObjects.id, { onDelete: "restrict" }),
    altText: varchar("alt_text", { length: 180 }),
    position: integer("position").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("product_images_media_unique").on(table.mediaId),
    index("product_images_product_position_idx").on(table.productId, table.position),
  ],
);

export const productStyles = pgTable(
  "product_styles",
  {
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    styleId: uuid("style_id")
      .notNull()
      .references(() => styles.id, { onDelete: "restrict" }),
  },
  (table) => [
    primaryKey({ columns: [table.productId, table.styleId] }),
    index("product_styles_style_idx").on(table.styleId),
  ],
);

export const favorites = pgTable(
  "favorites",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.productId] }),
    index("favorites_user_created_idx").on(table.userId, table.createdAt.desc()),
    index("favorites_product_idx").on(table.productId),
  ],
);
