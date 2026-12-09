import { conditionLabels, genderLabels, type SearchSort, type SitemapType, toWibIso } from "@preloved/shared";
import { type SQL, sql } from "drizzle-orm";
import { db } from "../../db/client";
import { offsetMeta } from "../../lib/openapi";
import { now } from "../../lib/time/clock";
import { cardSelect, publicProductCondition, queryCards } from "../products/cards";
import type { ProductCard } from "../products/schemas";
import { getSettings } from "../settings/service";
import type { SearchFilters, SearchQuery } from "./schemas";

type Facet =
  | "category"
  | "brand"
  | "gender"
  | "style"
  | "size"
  | "color"
  | "condition"
  | "location"
  | "price";

const FUZZY_THRESHOLD = 5;

export function inList(values: readonly (string | number)[]): SQL {
  return sql`(${sql.join(
    values.map((value) => sql`${value}`),
    sql`, `,
  )})`;
}

async function categoryIds(slug: string): Promise<string[]> {
  const rows = (await db.execute(sql`
    select c.id from categories c
    where c.is_active and (c.slug = ${slug} or c.parent_id = (select id from categories where slug = ${slug} and is_active))
  `)) as unknown as Array<{ id: string }>;
  return rows.map((row) => row.id);
}

type PreparedFilters = { filters: SearchFilters; categoryIds: string[] | null };

async function prepare(filters: SearchFilters): Promise<PreparedFilters> {
  return { filters, categoryIds: filters.category ? await categoryIds(filters.category) : null };
}

function tsQuery(q: string): SQL {
  return sql`websearch_to_tsquery('simple', immutable_unaccent(${q}))`;
}

function filterConditions(prepared: PreparedFilters, exclude?: Facet): SQL[] {
  const { filters } = prepared;
  const conditions: SQL[] = [publicProductCondition];
  if (prepared.categoryIds && exclude !== "category") {
    conditions.push(
      prepared.categoryIds.length > 0 ? sql`p.category_id in ${inList(prepared.categoryIds)}` : sql`false`,
    );
  }
  if (filters.brand.length > 0 && exclude !== "brand") {
    conditions.push(
      sql`p.brand_id in (select id from brands where status = 'active' and slug in ${inList(filters.brand)})`,
    );
  }
  if (filters.gender.length > 0 && exclude !== "gender") {
    conditions.push(sql`p.gender in ${inList(filters.gender)}`);
  }
  if (filters.style.length > 0 && exclude !== "style") {
    conditions.push(sql`exists (
      select 1 from product_styles ps join styles st on st.id = ps.style_id
      where ps.product_id = p.id and st.slug in ${inList(filters.style)}
    )`);
  }
  if (filters.size.length > 0 && exclude !== "size") {
    conditions.push(sql`p.size_id in (select id from sizes where slug in ${inList(filters.size)})`);
  }
  if (filters.color.length > 0 && exclude !== "color") {
    conditions.push(sql`p.color_id in (select id from colors where slug in ${inList(filters.color)})`);
  }
  if (filters.condition.length > 0 && exclude !== "condition") {
    conditions.push(sql`p.condition in ${inList(filters.condition)}`);
  }
  if (exclude !== "location") {
    if (filters.province) conditions.push(sql`p.province_code = ${filters.province}`);
    if (filters.city) conditions.push(sql`p.city_code = ${filters.city}`);
  }
  if (exclude !== "price") {
    if (filters.min_price !== undefined) conditions.push(sql`p.price >= ${filters.min_price}`);
    if (filters.max_price !== undefined) conditions.push(sql`p.price <= ${filters.max_price}`);
  }
  if (filters.seller) conditions.push(sql`u.username = ${filters.seller.toLowerCase()}`);
  return conditions;
}

function whereClause(conditions: SQL[]): SQL {
  return sql.join(conditions, sql` and `);
}

async function countWhere(conditions: SQL[]): Promise<number> {
  const rows = (await db.execute(sql`
    select count(*)::int as total
    from products p join users u on u.id = p.seller_id
    where ${whereClause(conditions)}
  `)) as unknown as Array<{ total: number }>;
  return rows[0]?.total ?? 0;
}

async function textCondition(q: string | undefined, baseConditions: SQL[]): Promise<SQL | null> {
  if (!q) return null;
  const query = tsQuery(q);
  const exact = sql`p.search_vector @@ ${query}`;
  const exactCount = await countWhere([...baseConditions, exact]);
  if (exactCount >= FUZZY_THRESHOLD) return exact;
  return sql`(${exact} or p.title % ${q})`;
}

function orderBy(sort: SearchSort, q: string | undefined): SQL {
  switch (sort) {
    case "relevance": {
      if (!q) return sql`p.published_at desc, p.id desc`;
      const query = tsQuery(q);
      return sql`(case when p.search_vector @@ ${query}
          then 1 + ts_rank_cd(p.search_vector, ${query}) + similarity(p.title, ${q}) * 0.1
          else similarity(p.title, ${q}) * 0.1 end) desc,
        p.published_at desc, p.id desc`;
    }
    case "price_asc":
      return sql`p.price asc, p.id asc`;
    case "price_desc":
      return sql`p.price desc, p.id desc`;
    case "popular":
      return sql`p.popularity_score desc, p.published_at desc, p.id desc`;
    default:
      return sql`p.published_at desc, p.id desc`;
  }
}

export function effectiveSort(sort: SearchSort | undefined, q: string | undefined): SearchSort {
  if (!sort) return q ? "relevance" : "newest";
  if (sort === "relevance" && !q) return "newest";
  return sort;
}

export async function search(
  query: SearchQuery,
  viewerId: string | null,
): Promise<{
  data: ProductCard[];
  meta: {
    query: string | null;
    sort: SearchSort;
    page: number;
    limit: number;
    total: number;
    total_pages: number;
  };
}> {
  const prepared = await prepare(query);
  const conditions = filterConditions(prepared);
  const text = await textCondition(query.q, conditions);
  if (text) conditions.push(text);
  const sort = effectiveSort(query.sort, query.q);
  const [total, data] = await Promise.all([
    countWhere(conditions),
    queryCards(sql`
      ${cardSelect(viewerId)}
      where ${whereClause(conditions)}
      order by ${orderBy(sort, query.q)}
      limit ${query.limit} offset ${(query.page - 1) * query.limit}
    `),
  ]);
  return { data, meta: { query: query.q ?? null, sort, ...offsetMeta(query.page, query.limit, total) } };
}

type FacetRow = { value: string; label: string; count: number; extra: string | null };

async function facet(
  prepared: PreparedFilters,
  exclude: Facet,
  text: SQL | null,
  select: SQL,
  joins: SQL,
  groupBy: SQL,
  orderClause: SQL,
  limit = 100,
): Promise<FacetRow[]> {
  const conditions = filterConditions(prepared, exclude);
  if (text) conditions.push(text);
  const rows = (await db.execute(sql`
    select ${select}, count(*)::int as count
    from products p join users u on u.id = p.seller_id
    ${joins}
    where ${whereClause(conditions)}
    group by ${groupBy}
    order by ${orderClause}
    limit ${limit}
  `)) as unknown as FacetRow[];
  return rows;
}

export async function filterFacets(query: SearchQuery) {
  const prepared = await prepare(query);
  const text = await textCondition(query.q, filterConditions(prepared));
  const [categories, brands, genders, styles, sizes, colors, conditions, provinces, price] =
    await Promise.all([
      facet(
        prepared,
        "category",
        text,
        sql`c.slug as value, c.name as label, parent.slug as extra`,
        sql`join categories c on c.id = p.category_id left join categories parent on parent.id = c.parent_id`,
        sql`c.slug, c.name, parent.slug, c.sort_order, parent.sort_order`,
        sql`parent.sort_order, c.sort_order`,
      ),
      facet(
        prepared,
        "brand",
        text,
        sql`b.slug as value, b.name as label, null as extra`,
        sql`join brands b on b.id = p.brand_id and b.status = 'active'`,
        sql`b.slug, b.name`,
        sql`count(*) desc, b.name asc`,
        50,
      ),
      facet(
        prepared,
        "gender",
        text,
        sql`p.gender::text as value, p.gender::text as label, null as extra`,
        sql``,
        sql`p.gender`,
        sql`p.gender`,
      ),
      facet(
        prepared,
        "style",
        text,
        sql`st.slug as value, st.name as label, null as extra`,
        sql`join product_styles ps on ps.product_id = p.id join styles st on st.id = ps.style_id`,
        sql`st.slug, st.name, st.sort_order`,
        sql`st.sort_order`,
      ),
      facet(
        prepared,
        "size",
        text,
        sql`s.slug as value, min(s.label) as label, null as extra`,
        sql`join sizes s on s.id = p.size_id`,
        sql`s.slug`,
        sql`min(s.sort_order), s.slug`,
      ),
      facet(
        prepared,
        "color",
        text,
        sql`co.slug as value, co.name as label, co.hex as extra`,
        sql`join colors co on co.id = p.color_id`,
        sql`co.slug, co.name, co.hex, co.sort_order`,
        sql`co.sort_order`,
      ),
      facet(
        prepared,
        "condition",
        text,
        sql`p.condition::text as value, p.condition::text as label, null as extra`,
        sql``,
        sql`p.condition`,
        sql`p.condition`,
      ),
      facet(
        prepared,
        "location",
        text,
        sql`pr.code as value, pr.name as label, null as extra`,
        sql`join provinces pr on pr.code = p.province_code`,
        sql`pr.code, pr.name`,
        sql`pr.name`,
      ),
      (async () => {
        const conditions = filterConditions(prepared, "price");
        if (text) conditions.push(text);
        const rows = (await db.execute(sql`
        select min(p.price)::bigint as min, max(p.price)::bigint as max
        from products p join users u on u.id = p.seller_id
        where ${whereClause(conditions)}
      `)) as unknown as Array<{ min: string | null; max: string | null }>;
        const row = rows[0];
        return {
          min: row?.min === null || row?.min === undefined ? null : Number(row.min),
          max: row?.max === null || row?.max === undefined ? null : Number(row.max),
        };
      })(),
    ]);
  const plain = (rows: FacetRow[]) =>
    rows.map((row) => ({ value: row.value, label: row.label, count: row.count }));
  return {
    categories: categories.map((row) => ({
      value: row.value,
      label: row.label,
      count: row.count,
      parent: row.extra,
    })),
    brands: plain(brands),
    genders: genders.map((row) => ({
      value: row.value,
      label: genderLabels[row.value as keyof typeof genderLabels] ?? row.value,
      count: row.count,
    })),
    styles: plain(styles),
    sizes: plain(sizes),
    colors: colors.map((row) => ({
      value: row.value,
      label: row.label,
      count: row.count,
      hex: row.extra ?? "#000000",
    })),
    conditions: conditions.map((row) => ({
      value: row.value,
      label: conditionLabels[row.value as keyof typeof conditionLabels] ?? row.value,
      count: row.count,
    })),
    provinces: plain(provinces),
    price,
  };
}

export const SITEMAP_PAGE_SIZE = 5000;

export async function sitemap(type: SitemapType, page: number) {
  const offset = (page - 1) * SITEMAP_PAGE_SIZE;
  let source: SQL;
  if (type === "products") {
    const settings = await getSettings();
    const soldCutoff = new Date(now().getTime() - settings.sold_product_index_days * 24 * 60 * 60_000);
    source = sql`
      select '/products/' || p.slug as path, p.updated_at as updated_at, p.id::text as sort_key
      from products p join users u on u.id = p.seller_id
      where (${publicProductCondition})
         or (p.status = 'sold' and p.published_at is not null and p.sold_at >= ${soldCutoff.toISOString()}::timestamptz)
    `;
  } else if (type === "categories") {
    source = sql`
      select '/categories/' || c.slug as path, c.created_at as updated_at, c.slug as sort_key
      from categories c where c.is_active
    `;
  } else if (type === "brands") {
    source = sql`
      select '/brands/' || b.slug as path, b.created_at as updated_at, b.slug as sort_key
      from brands b where b.status = 'active'
    `;
  } else {
    source = sql`
      select '/sellers/' || u.username as path, max(p.updated_at) as updated_at, u.username as sort_key
      from users u join products p on p.seller_id = u.id
      where u.status = 'active' and u.username is not null and p.status in ('active', 'reserved') and p.published_at is not null
      group by u.username
    `;
  }
  const [countRows, rows] = await Promise.all([
    db.execute(sql`select count(*)::int as total from (${source}) source`) as unknown as Promise<
      Array<{ total: number }>
    >,
    db.execute(
      sql`select path, updated_at from (${source}) source order by sort_key limit ${SITEMAP_PAGE_SIZE} offset ${offset}`,
    ) as unknown as Promise<Array<{ path: string; updated_at: string }>>,
  ]);
  return {
    data: rows.map((row) => ({ path: row.path, updated_at: toWibIso(row.updated_at) })),
    meta: offsetMeta(page, SITEMAP_PAGE_SIZE, countRows[0]?.total ?? 0),
  };
}
