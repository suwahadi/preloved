import type { SizeGroup } from "@preloved/shared";
import { normalizeName } from "@preloved/shared";
import { and, asc, eq, like, sql } from "drizzle-orm";
import { type DbExecutor, db } from "../../db/client";
import { brands, categories, cities, colors, provinces, sizes, styles, urlRedirects } from "../../db/schema";
import { publicProductCondition } from "../products/cards";

export async function findBrandBySlug(slug: string) {
  const [row] = await db.select().from(brands).where(eq(brands.slug, slug)).limit(1);
  return row;
}

export async function findBrandByNormalizedName(normalizedName: string, executor: DbExecutor = db) {
  const [row] = await executor
    .select()
    .from(brands)
    .where(eq(brands.normalizedName, normalizedName))
    .limit(1);
  return row;
}

export async function findBrandById(id: string, executor: DbExecutor = db) {
  const [row] = await executor.select().from(brands).where(eq(brands.id, id)).limit(1);
  return row;
}

export async function brandSlugExists(slug: string, executor: DbExecutor = db): Promise<boolean> {
  const [row] = await executor.select({ id: brands.id }).from(brands).where(eq(brands.slug, slug)).limit(1);
  return Boolean(row);
}

export async function insertPendingBrand(
  values: { name: string; normalizedName: string; slug: string; createdBy: string },
  executor: DbExecutor = db,
) {
  const [row] = await executor
    .insert(brands)
    .values({ ...values, status: "pending" })
    .onConflictDoNothing()
    .returning();
  return row;
}

export async function findRedirect(path: string) {
  const [row] = await db.select().from(urlRedirects).where(eq(urlRedirects.fromPath, path)).limit(1);
  return row;
}

export async function listActiveCategories() {
  return db
    .select()
    .from(categories)
    .where(eq(categories.isActive, true))
    .orderBy(asc(categories.sortOrder), asc(categories.name));
}

export async function searchActiveBrands(query: string | undefined, limit: number) {
  const normalized = query ? normalizeName(query) : "";
  const conditions = [eq(brands.status, "active")];
  if (normalized.length > 0) conditions.push(like(brands.normalizedName, `%${normalized}%`));
  return db
    .select({ id: brands.id, name: brands.name, slug: brands.slug, logoMediaId: brands.logoMediaId })
    .from(brands)
    .where(and(...conditions))
    .orderBy(
      normalized.length > 0 ? sql`position(${normalized} in ${brands.normalizedName})` : asc(brands.name),
      asc(brands.name),
    )
    .limit(limit);
}

const UNBRANDED_NORMALIZED_NAME = normalizeName("Unbranded");

export async function listPopularBrands(limit: number) {
  const rows = (await db.execute(sql`
    select b.id, b.name, b.slug, b.logo_media_id
    from brands b
    join products p on p.brand_id = b.id
    join users u on u.id = p.seller_id
    where b.status = 'active'
      and b.normalized_name <> ${UNBRANDED_NORMALIZED_NAME}
      and ${publicProductCondition}
    group by b.id, b.name, b.slug, b.logo_media_id
    order by count(*) desc, b.name asc
    limit ${limit}
  `)) as unknown as Array<{ id: string; name: string; slug: string; logo_media_id: string | null }>;
  return rows.map((row) => ({ id: row.id, name: row.name, slug: row.slug, logoMediaId: row.logo_media_id }));
}

export async function listActiveStyles() {
  return db
    .select({ id: styles.id, name: styles.name, slug: styles.slug })
    .from(styles)
    .where(eq(styles.isActive, true))
    .orderBy(asc(styles.sortOrder), asc(styles.name));
}

export async function listSizes(group: SizeGroup | undefined) {
  return db
    .select({ id: sizes.id, size_group: sizes.sizeGroup, label: sizes.label, slug: sizes.slug })
    .from(sizes)
    .where(group ? eq(sizes.sizeGroup, group) : undefined)
    .orderBy(asc(sizes.sizeGroup), asc(sizes.sortOrder));
}

export async function listColors() {
  return db
    .select({ id: colors.id, name: colors.name, slug: colors.slug, hex: colors.hex })
    .from(colors)
    .orderBy(asc(colors.sortOrder), asc(colors.name));
}

export async function listProvinces() {
  return db.select().from(provinces).orderBy(asc(provinces.name));
}

export async function findProvince(code: string) {
  const [row] = await db.select().from(provinces).where(eq(provinces.code, code)).limit(1);
  return row ?? null;
}

export async function listCities(provinceCode: string) {
  return db.select().from(cities).where(eq(cities.provinceCode, provinceCode)).orderBy(asc(cities.name));
}
