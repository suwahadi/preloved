import type { BrandStatus, ProductStatus } from "@preloved/shared";
import { type SQL, sql } from "drizzle-orm";
import { type DbExecutor, db } from "../../db/client";

export type AdminProductRow = {
  id: string;
  slug: string;
  title: string;
  status: ProductStatus;
  price: string;
  moderation_reason: string | null;
  seller_id: string;
  seller_username: string | null;
  seller_name: string;
  key_prefix: string | null;
  width: number | null;
  height: number | null;
  created_at: string;
  updated_at: string;
};

export async function listProducts(filters: {
  status?: ProductStatus | undefined;
  q?: string | undefined;
  limit: number;
  offset: number;
}): Promise<{ rows: AdminProductRow[]; total: number }> {
  const conditions: SQL[] = [sql`true`];
  if (filters.status) conditions.push(sql`p.status = ${filters.status}`);
  if (filters.q) conditions.push(sql`(p.title ilike ${`%${filters.q}%`} or p.slug = ${filters.q})`);
  const where = sql.join(conditions, sql` and `);
  const [rows, totals] = await Promise.all([
    db.execute(sql`
      select p.id, p.slug, p.title, p.status, p.price, p.moderation_reason, p.created_at, p.updated_at,
        u.id as seller_id, u.username as seller_username, u.name as seller_name,
        img.key_prefix, img.width, img.height
      from products p join users u on u.id = p.seller_id
      left join lateral (
        select m.key_prefix, m.width, m.height from product_images pi join media_objects m on m.id = pi.media_id
        where pi.product_id = p.id order by pi.position limit 1
      ) img on true
      where ${where}
      order by p.updated_at desc, p.id desc
      limit ${filters.limit} offset ${filters.offset}
    `) as unknown as Promise<AdminProductRow[]>,
    db.execute(sql`select count(*)::int as total from products p where ${where}`) as unknown as Promise<
      Array<{ total: number }>
    >,
  ]);
  return { rows, total: totals[0]?.total ?? 0 };
}

export type AdminBrandRow = {
  id: string;
  name: string;
  slug: string;
  status: BrandStatus;
  merged_into_id: string | null;
  merged_into_name: string | null;
  merged_into_slug: string | null;
  logo_media_id: string | null;
  product_count: number;
  created_at: string;
};

export async function listBrands(filters: {
  id?: string | undefined;
  status?: BrandStatus | undefined;
  q?: string | undefined;
  limit: number;
  offset: number;
}): Promise<{ rows: AdminBrandRow[]; total: number }> {
  const conditions: SQL[] = [sql`true`];
  if (filters.id) conditions.push(sql`b.id = ${filters.id}`);
  if (filters.status) conditions.push(sql`b.status = ${filters.status}`);
  if (filters.q) conditions.push(sql`b.name ilike ${`%${filters.q}%`}`);
  const where = sql.join(conditions, sql` and `);
  const [rows, totals] = await Promise.all([
    db.execute(sql`
      select b.id, b.name, b.slug, b.status, b.created_at, b.logo_media_id,
        t.id as merged_into_id, t.name as merged_into_name, t.slug as merged_into_slug,
        (select count(*)::int from products p where p.brand_id = b.id) as product_count
      from brands b left join brands t on t.id = b.merged_into_id
      where ${where}
      order by (b.status = 'pending') desc, b.name asc
      limit ${filters.limit} offset ${filters.offset}
    `) as unknown as Promise<AdminBrandRow[]>,
    db.execute(sql`select count(*)::int as total from brands b where ${where}`) as unknown as Promise<
      Array<{ total: number }>
    >,
  ]);
  return { rows, total: totals[0]?.total ?? 0 };
}

export async function upsertRedirect(fromPath: string, toPath: string, executor: DbExecutor): Promise<void> {
  await executor.execute(sql`
    insert into url_redirects (id, from_path, to_path) values (${Bun.randomUUIDv7()}, ${fromPath}, ${toPath})
    on conflict (from_path) do update set to_path = excluded.to_path
  `);
  await executor.execute(sql`update url_redirects set to_path = ${toPath} where to_path = ${fromPath}`);
}
