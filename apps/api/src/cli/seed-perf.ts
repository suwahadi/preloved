import { productConditions, productGenders } from "@preloved/shared";
import { sql } from "drizzle-orm";
import { closeDatabase, db } from "../db/client";
import { inList } from "../modules/search/service";
import { seedMasterData } from "./seed-master";
import {
  assertSeedAllowed,
  descriptionTemplates,
  majorCityCodes,
  seedPlaceholderMedia,
  titleAdjectives,
} from "./seed-support";

const PERF_DOMAIN = "perf.preloved.test";
const SHARED_IMAGES = 8;
const CHUNK = 10_000;

function readFlag(name: string, fallback: number): number {
  const prefix = `--${name}=`;
  const raw = Bun.argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
  const value = raw ? Number(raw) : fallback;
  if (!Number.isInteger(value) || value <= 0) throw new Error(`Nilai --${name} tidak valid.`);
  return value;
}

const textArray = (values: readonly string[]) =>
  sql`array[${sql.join(
    values.map((value) => sql`${value}::text`),
    sql`, `,
  )}]`;
const int = (value: number) => sql`${value}::int`;
const perfEmail = sql`${`%@${PERF_DOMAIN}`}::text`;

async function existingPerfProducts(): Promise<number> {
  const [row] = (await db.execute(sql`
    select count(*)::int as count from products p join users u on u.id = p.seller_id
    where u.email like ${perfEmail}
  `)) as unknown as Array<{ count: number }>;
  return row?.count ?? 0;
}

async function seedSellers(count: number): Promise<void> {
  await db.execute(sql`
    insert into users (id, email, email_verified_at, name, username, phone, age_confirmed_at)
    select gen_random_uuid(), 'seller' || g || ${`@${PERF_DOMAIN}`}::text, now(), 'Seller Perf ' || g, 'perf_' || g,
           '0812' || lpad(g::text, 8, '0'), now()
    from generate_series(1, ${int(count)}) g
    on conflict do nothing
  `);
  await db.execute(sql`
    with city_pool as (
      select array_agg(code order by priority, code) as codes, count(*)::int as total
      from (
        select code, case when code = any(${textArray(majorCityCodes)}) then 0 else 1 end as priority
        from cities
      ) ranked
    ),
    sellers as (
      select id, name, phone, random() as r from users
      where email like ${perfEmail}
        and not exists (select 1 from user_addresses a where a.user_id = users.id)
    ),
    picked as (
      select s.id, s.name, s.phone,
        case when s.r < 0.7
          then (${textArray(majorCityCodes)})[1 + floor(random() * ${int(majorCityCodes.length)})::int]
          else city_pool.codes[1 + floor(random() * city_pool.total)::int]
        end as city_code
      from sellers s cross join city_pool
    )
    insert into user_addresses (id, user_id, label, recipient_name, phone, province_code, city_code, district,
      postal_code, full_address, is_default_shipping, is_default_origin)
    select gen_random_uuid(), id, 'Rumah', name, phone, left(city_code, 2), city_code, 'Kecamatan Contoh', '12345',
           'Jl. Contoh No. 1', true, true
    from picked
  `);
}

async function seedSharedMedia(uploader: string): Promise<string[]> {
  const ids: string[] = [];
  for (let index = 0; index < SHARED_IMAGES; index += 1) {
    ids.push(
      await seedPlaceholderMedia({
        index,
        uploadedBy: uploader,
        keyPrefix: (mediaId) => `products/seed-perf/${mediaId}`,
      }),
    );
  }
  return ids;
}

async function insertProductChunk(start: number, size: number): Promise<void> {
  await db.execute(sql`
    with ctx as (
      select
        (select array_agg(c.id order by c.slug) from categories c where c.parent_id is not null and c.is_active) as cat_ids,
        (select array_agg(c.name order by c.slug) from categories c where c.parent_id is not null and c.is_active) as cat_names,
        (select array_agg(c.size_group::text order by c.slug) from categories c where c.parent_id is not null and c.is_active) as cat_groups,
        (select array_agg(b.id order by b.name) from brands b where b.status = 'active') as brand_ids,
        (select array_agg(b.name order by b.name) from brands b where b.status = 'active') as brand_names,
        (select array_agg(s.id order by s.sort_order) from sizes s where s.size_group = 'clothing') as clothing_sizes,
        (select array_agg(s.id order by s.sort_order) from sizes s where s.size_group = 'bottoms') as bottoms_sizes,
        (select array_agg(s.id order by s.sort_order) from sizes s where s.size_group = 'shoes') as shoes_sizes,
        (select array_agg(s.id order by s.sort_order) from sizes s where s.size_group = 'one_size') as one_sizes,
        (select array_agg(co.id order by co.sort_order) from colors co) as color_ids,
        (select array_agg(co.name order by co.sort_order) from colors co) as color_names,
        (select array_agg(u.id order by u.username) from users u where u.email like ${perfEmail}) as seller_ids,
        (select array_agg(a.city_code order by u.username) from users u
           join user_addresses a on a.user_id = u.id and a.is_default_origin
           where u.email like ${perfEmail}) as seller_cities
    ),
    base as (
      select g,
        1 + floor(random() * cardinality(ctx.cat_ids))::int as ci,
        1 + floor(power(random(), 2.5) * cardinality(ctx.brand_ids))::int as bi,
        1 + floor(random() * cardinality(ctx.color_ids))::int as coi,
        1 + floor(power(random(), 1.5) * cardinality(ctx.seller_ids))::int as si,
        random() as r_size, random() as r_price, random() as r_status, random() as r_age,
        random() as r_gender, random() as r_condition, random() as r_original, random() as r_views,
        1 + floor(random() * ${int(titleAdjectives.length)})::int as ai,
        1 + floor(random() * ${int(descriptionTemplates.length)})::int as di
      from generate_series(${int(start)}, ${int(start + size - 1)}) g cross join ctx
    ),
    shaped as (
      select b.*, ctx.cat_groups[b.ci] as size_group,
        greatest(1000, least(100000000, (round(exp(10.4 + b.r_price * 3.8) / 1000) * 1000)))::bigint as price,
        now() - (power(b.r_age, 1.6) * interval '365 days') as published_at,
        floor(power(b.r_views, 3) * 3000)::int as views,
        floor(power(b.r_views, 5) * 250)::int as favorites
      from base b cross join ctx
    )
    insert into products (id, seller_id, category_id, brand_id, size_id, color_id, gender, title, slug, description,
      condition, price, original_price, shipping_cost, weight_grams, is_negotiable, province_code, city_code, status,
      view_count, favorite_count, popularity_score, published_at, sold_at, created_at, updated_at)
    select
      gen_random_uuid(),
      ctx.seller_ids[s.si],
      ctx.cat_ids[s.ci],
      ctx.brand_ids[s.bi],
      case s.size_group
        when 'clothing' then ctx.clothing_sizes[1 + floor(s.r_size * cardinality(ctx.clothing_sizes))::int]
        when 'bottoms' then ctx.bottoms_sizes[1 + floor(s.r_size * cardinality(ctx.bottoms_sizes))::int]
        when 'shoes' then ctx.shoes_sizes[1 + floor(s.r_size * cardinality(ctx.shoes_sizes))::int]
        else ctx.one_sizes[1]
      end,
      ctx.color_ids[s.coi],
      ((${textArray(productGenders)})[1 + floor(s.r_gender * ${int(productGenders.length)})::int])::product_gender,
      ctx.brand_names[s.bi] || ' ' || ctx.cat_names[s.ci] || ' ' || ctx.color_names[s.coi] || ' ' ||
        (${textArray(titleAdjectives)})[s.ai],
      left(trim(both '-' from regexp_replace(lower(ctx.brand_names[s.bi] || ' ' || ctx.cat_names[s.ci] || ' ' ||
        ctx.color_names[s.coi]), '[^a-z0-9]+', '-', 'g')), 80) || '-p' || s.g,
      (${textArray(descriptionTemplates)})[s.di],
      ((${textArray(productConditions)})[1 + floor(s.r_condition * ${int(productConditions.length)})::int])::product_condition,
      s.price,
      case when s.r_original < 0.3 and s.price * 2 <= 100000000 then s.price * 2 else null end,
      case when s.r_original < 0.5 then 0 else 15000 end,
      300 + floor(s.r_size * 1200)::int,
      s.r_original < 0.8,
      left(ctx.seller_cities[s.si], 2),
      ctx.seller_cities[s.si],
      (case when s.r_status < 0.86 then 'active' when s.r_status < 0.94 then 'sold' else 'archived' end)::product_status,
      s.views,
      s.favorites,
      s.views + s.favorites * 5,
      s.published_at,
      case when s.r_status >= 0.86 and s.r_status < 0.94 then least(now(), s.published_at + interval '3 days') else null end,
      s.published_at - interval '1 hour',
      s.published_at
    from shaped s cross join ctx
  `);
}

async function attachImagesAndStyles(sharedIds: string[]): Promise<void> {
  await db.execute(sql`
    with shared as (
      select id, key_prefix, variants, width, height, uploaded_by,
             row_number() over (order by id) - 1 as k
      from media_objects where id in ${inList(sharedIds)}
    ),
    targets as (
      select p.id as product_id, gen_random_uuid() as media_id, abs(hashtext(p.id::text)) % ${int(sharedIds.length)} as k
      from products p join users u on u.id = p.seller_id
      where u.email like ${perfEmail}
        and not exists (select 1 from product_images pi where pi.product_id = p.id)
    ),
    media as (
      insert into media_objects (id, bucket, purpose, key_prefix, variants, width, height, uploaded_by, status)
      select t.media_id, 'public', 'product', s.key_prefix, s.variants, s.width, s.height, s.uploaded_by, 'active'
      from targets t join shared s on s.k = t.k
      returning id
    )
    insert into product_images (id, product_id, media_id, position)
    select gen_random_uuid(), t.product_id, t.media_id, 0 from targets t
  `);
  await db.execute(sql`
    with style_pool as (select array_agg(id order by sort_order) as ids from styles)
    insert into product_styles (product_id, style_id)
    select p.id, style_pool.ids[1 + abs(hashtext(p.id::text || pick::text)) % cardinality(style_pool.ids)]
    from products p
    join users u on u.id = p.seller_id
    cross join style_pool
    cross join generate_series(1, 2) pick
    where u.email like ${perfEmail}
      and (pick = 1 or abs(hashtext(p.id::text)) % 2 = 0)
    on conflict do nothing
  `);
}

export async function seedPerf(options: { products: number; sellers: number }): Promise<void> {
  assertSeedAllowed();
  await seedMasterData({ includeLocations: true });
  const started = performance.now();
  await seedSellers(options.sellers);
  const [firstSeller] = (await db.execute(
    sql`select id from users where email like ${perfEmail} order by username limit 1`,
  )) as unknown as Array<{ id: string }>;
  if (!firstSeller) throw new Error("Seller performa gagal dibuat.");
  const existingShared = (await db.execute(sql`
    select id from media_objects where key_prefix = 'products/seed-perf/' || id::text order by id
  `)) as unknown as Array<{ id: string }>;
  const sharedIds =
    existingShared.length > 0 ? existingShared.map((row) => row.id) : await seedSharedMedia(firstSeller.id);
  if ((await existingPerfProducts()) > 0) {
    console.log("Produk performa sudah ada. Lewati pembuatan produk.");
  } else {
    for (let start = 1; start <= options.products; start += CHUNK) {
      const size = Math.min(CHUNK, options.products - start + 1);
      await insertProductChunk(start, size);
      console.log(`Produk ${start + size - 1}/${options.products} dibuat.`);
    }
  }
  await attachImagesAndStyles(sharedIds);
  for (const table of ["products", "product_images", "product_styles", "media_objects", "users"]) {
    await db.execute(sql.raw(`vacuum analyze ${table}`));
  }
  const seconds = ((performance.now() - started) / 1000).toFixed(1);
  console.log(`Seed performa selesai dalam ${seconds} detik.`);
}

if (import.meta.main) {
  await seedPerf({ products: readFlag("products", 100_000), sellers: readFlag("sellers", 2_000) });
  await closeDatabase();
}
