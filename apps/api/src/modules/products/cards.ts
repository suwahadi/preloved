import { formatCityName, type ProductCondition, type ProductStatus, toWibIso } from "@preloved/shared";
import { type SQL, sql } from "drizzle-orm";
import { type DbExecutor, db } from "../../db/client";
import { publicMediaUrl } from "../../lib/media/urls";
import { now } from "../../lib/time/clock";
import type { ProductCard } from "./schemas";

export type CardRow = {
  id: string;
  slug: string;
  title: string;
  price: string | number;
  original_price: string | number | null;
  shipping_cost: string | number;
  status: ProductStatus;
  condition: ProductCondition;
  favorite_count: number;
  published_at: string | null;
  size_slug: string;
  size_label: string;
  brand_name: string;
  brand_slug: string;
  brand_status: string;
  city_name: string | null;
  city_type: "kabupaten" | "kota" | null;
  province_name: string | null;
  seller_username: string | null;
  seller_name: string;
  vacation_starts_at: string | null;
  vacation_ends_at: string | null;
  image_key_prefix: string | null;
  image_width: number | null;
  image_height: number | null;
  is_favorited: boolean;
};

export const publicProductCondition = sql`p.status in ('active', 'reserved') and p.published_at is not null and u.status = 'active'`;

export function cardSelect(viewerId: string | null): SQL {
  const favorited = viewerId
    ? sql`exists (select 1 from favorites f where f.product_id = p.id and f.user_id = ${viewerId})`
    : sql`false`;
  return sql`
    select p.id, p.slug, p.title, p.price, p.original_price, p.shipping_cost, p.status, p.condition,
      p.favorite_count, p.published_at,
      s.slug as size_slug, s.label as size_label,
      b.name as brand_name, b.slug as brand_slug, b.status as brand_status,
      c.name as city_name, c.type as city_type, pr.name as province_name,
      u.username as seller_username, u.name as seller_name,
      u.vacation_starts_at, u.vacation_ends_at,
      img.key_prefix as image_key_prefix, img.width as image_width, img.height as image_height,
      ${favorited} as is_favorited
    from products p
    join users u on u.id = p.seller_id
    join sizes s on s.id = p.size_id
    join brands b on b.id = p.brand_id
    left join cities c on c.code = p.city_code
    left join provinces pr on pr.code = p.province_code
    left join lateral (
      select m.key_prefix, m.width, m.height
      from product_images pi
      join media_objects m on m.id = pi.media_id
      where pi.product_id = p.id
      order by pi.position
      limit 1
    ) img on true
  `;
}

type DbTimestamp = Date | string | null;

function timeOf(value: Date | string): number {
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

export function sellerOnVacation(startsAt: DbTimestamp, endsAt: DbTimestamp, at: Date = now()): boolean {
  if (!startsAt || !endsAt) return false;
  return timeOf(startsAt) <= at.getTime() && at.getTime() < timeOf(endsAt);
}

export function thumbnailFor(keyPrefix: string | null, width: number | null, height: number | null) {
  if (!keyPrefix) return null;
  return {
    thumb: publicMediaUrl(keyPrefix, "thumb"),
    medium: publicMediaUrl(keyPrefix, "medium"),
    width: width ?? 0,
    height: height ?? 0,
  };
}

export function toCard(row: CardRow): ProductCard {
  const onVacation = sellerOnVacation(row.vacation_starts_at, row.vacation_ends_at);
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    price: Number(row.price),
    original_price: row.original_price === null ? null : Number(row.original_price),
    shipping_cost: Number(row.shipping_cost),
    currency: "IDR",
    status: row.status,
    condition: row.condition,
    size: { slug: row.size_slug, label: row.size_label },
    brand: { name: row.brand_name, slug: row.brand_slug, is_verified: row.brand_status === "active" },
    location: {
      city:
        row.city_name && row.city_type ? formatCityName({ name: row.city_name, type: row.city_type }) : null,
      province: row.province_name,
    },
    thumbnail: thumbnailFor(row.image_key_prefix, row.image_width, row.image_height),
    seller: {
      username: row.seller_username,
      name: row.seller_name,
      on_vacation: onVacation,
      vacation_ends_at: onVacation && row.vacation_ends_at ? toWibIso(row.vacation_ends_at) : null,
    },
    favorite_count: Number(row.favorite_count),
    is_favorited: Boolean(row.is_favorited),
    published_at: row.published_at ? toWibIso(row.published_at) : null,
  };
}

export async function queryCards(query: SQL, executor: DbExecutor = db): Promise<ProductCard[]> {
  const rows = (await executor.execute(query)) as unknown as CardRow[];
  return rows.map(toCard);
}
