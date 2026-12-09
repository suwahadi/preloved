import { toWibIso } from "@preloved/shared";
import { sql } from "drizzle-orm";
import { db } from "../../db/client";
import { notFound } from "../../lib/errors";
import { avatarUrl } from "../../lib/media/urls";
import { decodeCursor, encodeCursor, offsetMeta } from "../../lib/openapi";
import { cardSelect, publicProductCondition, queryCards } from "../products/cards";
import type { ProductCard } from "../products/schemas";
import * as repository from "./repository";
import type { FavoriteState, FollowedSeller } from "./schemas";

export async function addFavorite(userId: string, productId: string): Promise<FavoriteState> {
  return db.transaction(async (tx) => {
    const product = await repository.findFavoritableProduct(productId, tx);
    if (!product) {
      const existing = await repository.currentFavoriteCount(productId, tx);
      if (existing === null) throw notFound("Produk tidak ditemukan.");
      const removable = await tx.execute(
        sql`select 1 from favorites where user_id = ${userId} and product_id = ${productId}`,
      );
      if (removable.length === 0) throw notFound("Produk tidak ditemukan.");
      return { product_id: productId, favorited: true, favorite_count: existing };
    }
    const inserted = await repository.insertFavorite(userId, productId, tx);
    const count = inserted
      ? await repository.adjustFavoriteCount(productId, 1, tx)
      : ((await repository.currentFavoriteCount(productId, tx)) ?? 0);
    return { product_id: productId, favorited: true, favorite_count: count };
  });
}

export async function removeFavorite(userId: string, productId: string): Promise<FavoriteState> {
  return db.transaction(async (tx) => {
    const deleted = await repository.deleteFavorite(userId, productId, tx);
    const count = deleted
      ? await repository.adjustFavoriteCount(productId, -1, tx)
      : await repository.currentFavoriteCount(productId, tx);
    if (count === null) throw notFound("Produk tidak ditemukan.");
    return { product_id: productId, favorited: false, favorite_count: count };
  });
}

export async function listFavorites(
  userId: string,
  page: number,
  limit: number,
): Promise<{ data: ProductCard[]; meta: ReturnType<typeof offsetMeta> }> {
  const visible = sql`(${publicProductCondition} or (p.status = 'sold' and p.published_at is not null))`;
  const [data, totals] = await Promise.all([
    queryCards(sql`
      ${cardSelect(userId)}
      join favorites fav on fav.product_id = p.id and fav.user_id = ${userId}
      where ${visible}
      order by fav.created_at desc, p.id desc
      limit ${limit} offset ${(page - 1) * limit}
    `),
    db.execute(sql`
      select count(*)::int as total
      from favorites fav join products p on p.id = fav.product_id join users u on u.id = p.seller_id
      where fav.user_id = ${userId} and ${visible}
    `) as unknown as Promise<Array<{ total: number }>>,
  ]);
  return { data, meta: offsetMeta(page, limit, totals[0]?.total ?? 0) };
}

export async function listFollowing(
  userId: string,
  page: number,
  limit: number,
): Promise<{ data: FollowedSeller[]; meta: ReturnType<typeof offsetMeta> }> {
  const { rows, total } = await repository.listFollowedSellers(userId, limit, (page - 1) * limit);
  return {
    data: rows.map((row) => ({
      id: row.id,
      username: row.username,
      name: row.name,
      avatar_url: avatarUrl(row.id, row.avatar_media_id),
      active_listing_count: row.active_listing_count,
      followed_at: toWibIso(row.followed_at),
    })),
    meta: offsetMeta(page, limit, total),
  };
}

type FeedCursor = { i: string };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function followingFeed(
  userId: string,
  cursor: string | undefined,
  limit: number,
): Promise<{ data: ProductCard[]; meta: { next_cursor: string | null; limit: number } }> {
  const decoded = decodeCursor<FeedCursor>(cursor);
  const after =
    decoded && typeof decoded.i === "string" && UUID_PATTERN.test(decoded.i)
      ? sql`and (p.published_at, p.id) < (select c.published_at, c.id from products c where c.id = ${decoded.i})`
      : sql``;
  const rows = await queryCards(sql`
    ${cardSelect(userId)}
    where ${publicProductCondition}
      and p.seller_id in (select seller_id from user_follows where follower_id = ${userId})
      ${after}
    order by p.published_at desc, p.id desc
    limit ${limit + 1}
  `);
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  const nextCursor = rows.length > limit && last ? encodeCursor({ i: last.id }) : null;
  return { data: page, meta: { next_cursor: nextCursor, limit } };
}
