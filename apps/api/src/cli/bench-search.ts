import { sql } from "drizzle-orm";
import { closeDatabase, db } from "../db/client";
import { getProductBySlug } from "../modules/products/service";
import { type SearchQuery, SearchQuerySchema } from "../modules/search/schemas";
import { filterFacets, search } from "../modules/search/service";

const WARMUP = 5;
const ITERATIONS = Number(Bun.argv.find((arg) => arg.startsWith("--iterations="))?.split("=")[1] ?? 40);

type Scenario = { name: string; run: () => Promise<unknown> };

function percentile(sorted: number[], fraction: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.ceil(fraction * sorted.length) - 1);
  return sorted[Math.max(0, index)] ?? 0;
}

const query = (input: Record<string, unknown>): SearchQuery => SearchQuerySchema.parse(input);

async function sampleValues() {
  const brands = (await db.execute(sql`
    select b.slug from brands b join products p on p.brand_id = b.id and p.status = 'active'
    group by b.slug order by count(*) desc limit 3
  `)) as unknown as Array<{ slug: string }>;
  const [leaf] = (await db.execute(sql`
    select c.slug from categories c join products p on p.category_id = c.id and p.status = 'active'
    where c.size_group = 'clothing' group by c.slug order by count(*) desc limit 1
  `)) as unknown as Array<{ slug: string }>;
  const [parent] = (await db.execute(sql`
    select slug from categories where parent_id is null order by sort_order limit 1
  `)) as unknown as Array<{ slug: string }>;
  const [size] = (await db.execute(sql`
    select slug from sizes where size_group = 'clothing' and slug = 'm'
  `)) as unknown as Array<{ slug: string }>;
  const [product] = (await db.execute(sql`
    select slug from products where status = 'active' order by popularity_score desc limit 1
  `)) as unknown as Array<{ slug: string }>;
  if (!leaf || !parent || !product || brands.length === 0) {
    throw new Error("Data tidak cukup. Jalankan bun run db:seed:perf dulu.");
  }
  return {
    brands: brands.map((row) => row.slug),
    leaf: leaf.slug,
    parent: parent.slug,
    size: size?.slug ?? "m",
    product: product.slug,
  };
}

async function main(): Promise<void> {
  const sample = await sampleValues();
  const [firstBrand = "", secondBrand = ""] = sample.brands;
  const scenarios: Scenario[] = [
    { name: "feed terbaru tanpa filter", run: () => search(query({}), null) },
    { name: "q=kaos", run: () => search(query({ q: "kaos" }), null) },
    { name: "q=nike hitam original", run: () => search(query({ q: "nike hitam original" }), null) },
    { name: "q typo (fuzzy)", run: () => search(query({ q: "uniqloo kemejaa" }), null) },
    { name: `kategori ${sample.leaf}`, run: () => search(query({ category: sample.leaf }), null) },
    {
      name: `kategori induk + gender + harga`,
      run: () =>
        search(
          query({ category: sample.parent, gender: "women", min_price: "50000", max_price: "300000" }),
          null,
        ),
    },
    {
      name: "2 brand + size + price_asc",
      run: () =>
        search(query({ brand: `${firstBrand},${secondBrand}`, size: sample.size, sort: "price_asc" }), null),
    },
    {
      name: "provinsi + kondisi + popular",
      run: () => search(query({ province: "31", condition: "very_good,good", sort: "popular" }), null),
    },
    { name: "halaman 50", run: () => search(query({ page: "50" }), null) },
    { name: "facets q=kaos", run: () => filterFacets(query({ q: "kaos" })) },
    { name: `facets kategori ${sample.leaf}`, run: () => filterFacets(query({ category: sample.leaf })) },
    { name: "detail produk", run: () => getProductBySlug(sample.product, null) },
  ];

  const all: number[] = [];
  const rows: Array<Record<string, string | number>> = [];
  for (const scenario of scenarios) {
    for (let index = 0; index < WARMUP; index += 1) await scenario.run();
    const timings: number[] = [];
    for (let index = 0; index < ITERATIONS; index += 1) {
      const started = performance.now();
      await scenario.run();
      timings.push(performance.now() - started);
    }
    timings.sort((a, b) => a - b);
    all.push(...timings);
    rows.push({
      skenario: scenario.name,
      p50_ms: Number(percentile(timings, 0.5).toFixed(1)),
      p95_ms: Number(percentile(timings, 0.95).toFixed(1)),
      max_ms: Number((timings.at(-1) ?? 0).toFixed(1)),
    });
  }
  all.sort((a, b) => a - b);
  console.table(rows);
  console.log(
    `Semua skenario: p50 ${percentile(all, 0.5).toFixed(1)} ms, p95 ${percentile(all, 0.95).toFixed(1)} ms (${all.length} sampel).`,
  );
}

if (import.meta.main) {
  await main();
  await closeDatabase();
}
