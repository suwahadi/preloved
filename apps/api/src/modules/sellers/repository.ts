import { sql } from "drizzle-orm";
import { db } from "../../db/client";

export type SellerRow = {
  id: string;
  username: string;
  name: string;
  bio: string | null;
  avatar_media_id: string | null;
  vacation_starts_at: string | null;
  vacation_ends_at: string | null;
  created_at: string;
  follower_count: number;
  active_listing_count: number;
  sold_count: number;
  rating_average: string | null;
  rating_count: number;
  cancellations_90d: number;
  city_name: string | null;
  city_type: "kabupaten" | "kota" | null;
};

export async function findActiveSeller(
  username: string,
  cancellationSince: Date,
): Promise<SellerRow | undefined> {
  const rows = (await db.execute(sql`
    select u.id, u.username, u.name, u.bio, u.avatar_media_id, u.vacation_starts_at, u.vacation_ends_at, u.created_at,
      (select count(*)::int from user_follows f where f.seller_id = u.id) as follower_count,
      (select count(*)::int from products p where p.seller_id = u.id and p.status in ('active', 'reserved') and p.published_at is not null) as active_listing_count,
      (select count(*)::int from products p where p.seller_id = u.id and p.status = 'sold') as sold_count,
      (select avg(r.rating)::text from reviews r where r.seller_id = u.id and r.status = 'visible') as rating_average,
      (select count(*)::int from reviews r where r.seller_id = u.id and r.status = 'visible') as rating_count,
      (select count(*)::int from orders o where o.seller_id = u.id and o.status = 'cancelled'
        and o.paid_at is not null and o.cancelled_at >= ${cancellationSince.toISOString()}::timestamptz) as cancellations_90d,
      origin_city.name as city_name, origin_city.type as city_type
    from users u
    left join user_addresses origin on origin.user_id = u.id and origin.is_default_origin
    left join cities origin_city on origin_city.code = origin.city_code
    where u.username = ${username.toLowerCase()} and u.status = 'active'
  `)) as unknown as SellerRow[];
  return rows[0];
}

export async function isFollowing(followerId: string, sellerId: string): Promise<boolean> {
  const rows = await db.execute(
    sql`select 1 from user_follows where follower_id = ${followerId} and seller_id = ${sellerId}`,
  );
  return rows.length > 0;
}

export async function follow(followerId: string, sellerId: string): Promise<void> {
  await db.execute(sql`
    insert into user_follows (follower_id, seller_id) values (${followerId}, ${sellerId})
    on conflict do nothing
  `);
}

export async function unfollow(followerId: string, sellerId: string): Promise<void> {
  await db.execute(
    sql`delete from user_follows where follower_id = ${followerId} and seller_id = ${sellerId}`,
  );
}

export async function followerCount(sellerId: string): Promise<number> {
  const rows = (await db.execute(
    sql`select count(*)::int as total from user_follows where seller_id = ${sellerId}`,
  )) as unknown as Array<{ total: number }>;
  return rows[0]?.total ?? 0;
}

export type ReviewRow = {
  id: string;
  rating: number;
  comment: string | null;
  reviewer_name: string;
  product_title: string;
  created_at: string;
};

export async function listVisibleReviews(
  sellerId: string,
  limit: number,
  offset: number,
): Promise<{ rows: ReviewRow[]; total: number }> {
  const [rows, totals] = await Promise.all([
    db.execute(sql`
      select r.id, r.rating, r.comment, u.name as reviewer_name, o.product_snapshot->>'title' as product_title, r.created_at
      from reviews r
      join users u on u.id = r.reviewer_id
      join orders o on o.id = r.order_id
      where r.seller_id = ${sellerId} and r.status = 'visible'
      order by r.created_at desc, r.id desc
      limit ${limit} offset ${offset}
    `) as unknown as Promise<ReviewRow[]>,
    db.execute(sql`
      select count(*)::int as total from reviews where seller_id = ${sellerId} and status = 'visible'
    `) as unknown as Promise<Array<{ total: number }>>,
  ]);
  return { rows, total: totals[0]?.total ?? 0 };
}
