import { sql } from "drizzle-orm";
import { type DbExecutor, db } from "../../db/client";

export async function insertFavorite(
  userId: string,
  productId: string,
  executor: DbExecutor,
): Promise<boolean> {
  const rows = await executor.execute(sql`
    insert into favorites (user_id, product_id) values (${userId}, ${productId})
    on conflict do nothing
    returning product_id
  `);
  return rows.length > 0;
}

export async function deleteFavorite(
  userId: string,
  productId: string,
  executor: DbExecutor,
): Promise<boolean> {
  const rows = await executor.execute(sql`
    delete from favorites where user_id = ${userId} and product_id = ${productId}
    returning product_id
  `);
  return rows.length > 0;
}

export async function adjustFavoriteCount(
  productId: string,
  delta: 1 | -1,
  executor: DbExecutor,
): Promise<number> {
  const rows = (await executor.execute(sql`
    update products
    set favorite_count = greatest(favorite_count + ${delta}, 0),
        popularity_score = greatest(popularity_score + ${delta}, 0)
    where id = ${productId}
    returning favorite_count
  `)) as unknown as Array<{ favorite_count: number }>;
  return rows[0]?.favorite_count ?? 0;
}

export async function currentFavoriteCount(
  productId: string,
  executor: DbExecutor = db,
): Promise<number | null> {
  const rows = (await executor.execute(
    sql`select favorite_count from products where id = ${productId}`,
  )) as unknown as Array<{ favorite_count: number }>;
  return rows[0]?.favorite_count ?? null;
}

export async function findFavoritableProduct(productId: string, executor: DbExecutor = db) {
  const rows = (await executor.execute(sql`
    select p.id from products p join users u on u.id = p.seller_id
    where p.id = ${productId} and p.status in ('active', 'reserved') and p.published_at is not null and u.status = 'active'
  `)) as unknown as Array<{ id: string }>;
  return rows[0];
}

export type FollowedSellerRow = {
  id: string;
  username: string | null;
  name: string;
  avatar_media_id: string | null;
  active_listing_count: number;
  followed_at: string;
};

export async function listFollowedSellers(
  userId: string,
  limit: number,
  offset: number,
): Promise<{ rows: FollowedSellerRow[]; total: number }> {
  const [rows, totals] = await Promise.all([
    db.execute(sql`
      select u.id, u.username, u.name, u.avatar_media_id, f.created_at as followed_at,
        (select count(*)::int from products p where p.seller_id = u.id and p.status in ('active', 'reserved') and p.published_at is not null) as active_listing_count
      from user_follows f join users u on u.id = f.seller_id
      where f.follower_id = ${userId} and u.status = 'active'
      order by f.created_at desc, u.id desc
      limit ${limit} offset ${offset}
    `) as unknown as Promise<FollowedSellerRow[]>,
    db.execute(sql`
      select count(*)::int as total from user_follows f join users u on u.id = f.seller_id
      where f.follower_id = ${userId} and u.status = 'active'
    `) as unknown as Promise<Array<{ total: number }>>,
  ]);
  return { rows, total: totals[0]?.total ?? 0 };
}
