import { asc, eq, sql } from "drizzle-orm";
import { type DbExecutor, db, type Transaction } from "../../db/client";
import { categories, colors, products, sizes, styles } from "../../db/schema";

export type CategoryRow = typeof categories.$inferSelect;
export type StyleRow = typeof styles.$inferSelect;
export type SizeRow = typeof sizes.$inferSelect;
export type ColorRow = typeof colors.$inferSelect;

export async function listCategories() {
  return db
    .select({
      category: categories,
      productCount: sql<number>`(select count(*)::int from products p where p.category_id = "categories"."id")`,
    })
    .from(categories)
    .orderBy(asc(categories.sortOrder), asc(categories.name));
}

export async function listStyles() {
  return db
    .select({
      style: styles,
      productCount: sql<number>`(select count(*)::int from product_styles ps where ps.style_id = "styles"."id")`,
    })
    .from(styles)
    .orderBy(asc(styles.sortOrder), asc(styles.name));
}

export async function listSizes() {
  return db
    .select({
      size: sizes,
      productCount: sql<number>`(select count(*)::int from products p where p.size_id = "sizes"."id")`,
    })
    .from(sizes)
    .orderBy(asc(sizes.sizeGroup), asc(sizes.sortOrder), asc(sizes.label));
}

export async function listColors() {
  return db
    .select({
      color: colors,
      productCount: sql<number>`(select count(*)::int from products p where p.color_id = "colors"."id")`,
    })
    .from(colors)
    .orderBy(asc(colors.sortOrder), asc(colors.name));
}

export async function findCategory(id: string): Promise<CategoryRow | undefined> {
  const [row] = await db.select().from(categories).where(eq(categories.id, id)).limit(1);
  return row;
}

export async function lockCategory(tx: Transaction, id: string): Promise<CategoryRow | undefined> {
  const [row] = await tx.select().from(categories).where(eq(categories.id, id)).for("update");
  return row;
}

export async function lockStyle(tx: Transaction, id: string): Promise<StyleRow | undefined> {
  const [row] = await tx.select().from(styles).where(eq(styles.id, id)).for("update");
  return row;
}

export async function lockSize(tx: Transaction, id: string): Promise<SizeRow | undefined> {
  const [row] = await tx.select().from(sizes).where(eq(sizes.id, id)).for("update");
  return row;
}

export async function lockColor(tx: Transaction, id: string): Promise<ColorRow | undefined> {
  const [row] = await tx.select().from(colors).where(eq(colors.id, id)).for("update");
  return row;
}

export async function categoryHasProducts(id: string, executor: DbExecutor): Promise<boolean> {
  const [row] = await executor
    .select({ id: products.id })
    .from(products)
    .where(eq(products.categoryId, id))
    .limit(1);
  return Boolean(row);
}

export async function categoryHasChildren(id: string, executor: DbExecutor): Promise<boolean> {
  const [row] = await executor
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.parentId, id))
    .limit(1);
  return Boolean(row);
}

export type MasterDataKind = "category" | "style" | "size" | "color";

export async function usageCount(kind: MasterDataKind, id: string): Promise<number> {
  const query = {
    category: sql`select count(*)::int as total from products where category_id = ${id}`,
    style: sql`select count(*)::int as total from product_styles where style_id = ${id}`,
    size: sql`select count(*)::int as total from products where size_id = ${id}`,
    color: sql`select count(*)::int as total from products where color_id = ${id}`,
  }[kind];
  const rows = (await db.execute(query)) as unknown as Array<{ total: number }>;
  return rows[0]?.total ?? 0;
}

export async function touchCategoryProducts(categoryId: string, batchSize: number): Promise<number> {
  let total = 0;
  let lastId = "00000000-0000-0000-0000-000000000000";
  for (;;) {
    const rows = (await db.execute(sql`
      update products set category_id = category_id
      where id in (
        select id from products where category_id = ${categoryId} and id > ${lastId}
        order by id limit ${batchSize}
      )
      returning id
    `)) as unknown as Array<{ id: string }>;
    if (rows.length === 0) return total;
    total += rows.length;
    lastId =
      rows
        .map((row) => row.id)
        .sort()
        .at(-1) ?? lastId;
  }
}
