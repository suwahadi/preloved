import { and, asc, count, eq, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { type DbExecutor, db } from "../../db/client";
import {
  blockedKeywords,
  brands,
  categories,
  cities,
  colors,
  mediaObjects,
  orders,
  priceOffers,
  productImages,
  productStyles,
  products,
  reviews,
  sizes,
  styles,
  userAddresses,
  userFollows,
  users,
} from "../../db/schema";

export type ProductRow = typeof products.$inferSelect;

export async function findProductById(
  id: string,
  executor: DbExecutor = db,
): Promise<ProductRow | undefined> {
  const [row] = await executor.select().from(products).where(eq(products.id, id)).limit(1);
  return row;
}

export async function lockProduct(id: string, executor: DbExecutor): Promise<ProductRow | undefined> {
  const [row] = await executor.select().from(products).where(eq(products.id, id)).for("update").limit(1);
  return row;
}

export async function findProductBySlug(slug: string): Promise<ProductRow | undefined> {
  const [row] = await db.select().from(products).where(eq(products.slug, slug)).limit(1);
  return row;
}

export async function findCategory(id: string, executor: DbExecutor = db) {
  const [row] = await executor.select().from(categories).where(eq(categories.id, id)).limit(1);
  return row;
}

export async function findBrand(id: string, executor: DbExecutor = db) {
  const [row] = await executor.select().from(brands).where(eq(brands.id, id)).limit(1);
  return row;
}

export async function findSize(id: string, executor: DbExecutor = db) {
  const [row] = await executor.select().from(sizes).where(eq(sizes.id, id)).limit(1);
  return row;
}

export async function findColor(id: string, executor: DbExecutor = db) {
  const [row] = await executor.select().from(colors).where(eq(colors.id, id)).limit(1);
  return row;
}

export async function findActiveStyles(ids: string[], executor: DbExecutor = db) {
  if (ids.length === 0) return [];
  return executor
    .select()
    .from(styles)
    .where(and(inArray(styles.id, ids), eq(styles.isActive, true)));
}

export async function activeBlockedKeywords(executor: DbExecutor = db): Promise<string[]> {
  const rows = await executor
    .select({ keyword: blockedKeywords.keyword })
    .from(blockedKeywords)
    .where(eq(blockedKeywords.isActive, true));
  return rows.map((row) => row.keyword);
}

export async function productHasOrders(productId: string, executor: DbExecutor = db): Promise<boolean> {
  const [row] = await executor
    .select({ one: sql<number>`1` })
    .from(orders)
    .where(eq(orders.productId, productId))
    .limit(1);
  return Boolean(row);
}

export async function productHasOffers(productId: string, executor: DbExecutor = db): Promise<boolean> {
  const [row] = await executor
    .select({ one: sql<number>`1` })
    .from(priceOffers)
    .where(eq(priceOffers.productId, productId))
    .limit(1);
  return Boolean(row);
}

export async function expirePendingOffers(productId: string, executor: DbExecutor): Promise<number> {
  const rows = await executor
    .update(priceOffers)
    .set({ status: "expired", respondedAt: sql`now()` })
    .where(and(eq(priceOffers.productId, productId), eq(priceOffers.status, "pending")))
    .returning({ id: priceOffers.id });
  return rows.length;
}

export async function archiveSellerListings(
  sellerId: string,
  statuses: Array<ProductRow["status"]>,
  executor: DbExecutor,
): Promise<string[]> {
  const targets = await executor
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.sellerId, sellerId), inArray(products.status, statuses)))
    .for("update");
  const ids = targets.map((row) => row.id);
  if (ids.length === 0) return [];
  await executor
    .update(priceOffers)
    .set({ status: "expired", respondedAt: sql`now()` })
    .where(and(inArray(priceOffers.productId, ids), eq(priceOffers.status, "pending")));
  await executor
    .update(products)
    .set({ status: "archived", updatedAt: sql`now()` })
    .where(inArray(products.id, ids));
  return ids;
}

export async function replaceStyles(
  productId: string,
  styleIds: string[],
  executor: DbExecutor,
): Promise<void> {
  await executor.delete(productStyles).where(eq(productStyles.productId, productId));
  if (styleIds.length > 0) {
    await executor.insert(productStyles).values(styleIds.map((styleId) => ({ productId, styleId })));
  }
}

export async function listProductImages(productId: string, executor: DbExecutor = db) {
  return executor
    .select({
      id: productImages.id,
      mediaId: productImages.mediaId,
      position: productImages.position,
      altText: productImages.altText,
      keyPrefix: mediaObjects.keyPrefix,
      width: mediaObjects.width,
      height: mediaObjects.height,
    })
    .from(productImages)
    .innerJoin(mediaObjects, eq(mediaObjects.id, productImages.mediaId))
    .where(eq(productImages.productId, productId))
    .orderBy(asc(productImages.position));
}

export async function countProductImages(productId: string, executor: DbExecutor = db): Promise<number> {
  const [row] = await executor
    .select({ value: count() })
    .from(productImages)
    .where(eq(productImages.productId, productId));
  return row?.value ?? 0;
}

export async function listProductStyles(productId: string) {
  return db
    .select({ id: styles.id, name: styles.name, slug: styles.slug })
    .from(productStyles)
    .innerJoin(styles, eq(styles.id, productStyles.styleId))
    .where(eq(productStyles.productId, productId))
    .orderBy(asc(styles.sortOrder));
}

const parentCategories = alias(categories, "parent_categories");

export async function loadProductRelations(product: ProductRow) {
  const [relations] = await db
    .select({
      categoryName: categories.name,
      categorySlug: categories.slug,
      parentName: parentCategories.name,
      parentSlug: parentCategories.slug,
      brandName: brands.name,
      brandSlug: brands.slug,
      brandStatus: brands.status,
      sizeSlug: sizes.slug,
      sizeLabel: sizes.label,
      colorName: colors.name,
      colorSlug: colors.slug,
      colorHex: colors.hex,
    })
    .from(categories)
    .leftJoin(parentCategories, eq(parentCategories.id, categories.parentId))
    .innerJoin(brands, eq(brands.id, product.brandId))
    .innerJoin(sizes, eq(sizes.id, product.sizeId))
    .innerJoin(colors, eq(colors.id, product.colorId))
    .where(eq(categories.id, product.categoryId))
    .limit(1);
  return relations;
}

export async function loadSellerSummary(sellerId: string) {
  const [seller] = await db.select().from(users).where(eq(users.id, sellerId)).limit(1);
  const [followers] = await db
    .select({ value: count() })
    .from(userFollows)
    .where(eq(userFollows.sellerId, sellerId));
  const [rating] = await db
    .select({
      average: sql<string | null>`avg(${reviews.rating})`,
      total: count(),
    })
    .from(reviews)
    .where(and(eq(reviews.sellerId, sellerId), eq(reviews.status, "visible")));
  const [originCity] = await db
    .select({ name: cities.name, type: cities.type })
    .from(userAddresses)
    .innerJoin(cities, eq(cities.code, userAddresses.cityCode))
    .where(and(eq(userAddresses.userId, sellerId), eq(userAddresses.isDefaultOrigin, true)))
    .limit(1);
  return {
    seller,
    originCity: originCity ?? null,
    followerCount: followers?.value ?? 0,
    ratingAverage: rating?.average ? Math.round(Number(rating.average) * 10) / 10 : null,
    ratingCount: rating?.total ?? 0,
  };
}

export async function isFavorited(userId: string, productId: string): Promise<boolean> {
  const rows = await db.execute(
    sql`select 1 from favorites where user_id = ${userId} and product_id = ${productId} limit 1`,
  );
  return rows.length > 0;
}

export async function lookupCityAndProvince(cityCode: string | null) {
  if (!cityCode) return null;
  const rows = (await db.execute(sql`
    select c.name as city_name, c.type as city_type, p.name as province_name
    from cities c join provinces p on p.code = c.province_code
    where c.code = ${cityCode}
  `)) as unknown as Array<{ city_name: string; city_type: "kabupaten" | "kota"; province_name: string }>;
  return rows[0] ?? null;
}
