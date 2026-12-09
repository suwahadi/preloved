import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { type MasterIds, makeSeller, masterIds, publishedListing } from "../helpers/catalog";
import { type ErrorBody, registerUser, TestClient } from "../helpers/client";
import { getHarness, type Harness } from "../helpers/harness";

let harness: Harness;
let ids: MasterIds;

type SearchBody = {
  data: Array<{ id: string; title: string; price: number; status: string; is_favorited: boolean }>;
  meta: { total: number; total_pages: number; sort: string; page: number; query: string | null };
};

beforeAll(async () => {
  harness = await getHarness();
});

beforeEach(async () => {
  await harness.reset();
  ids = await masterIds(harness);
});

async function seedCatalog() {
  const jakarta = await makeSeller(harness, { cityCode: "31.74", provinceCode: "31" });
  const bandung = await makeSeller(harness, { cityCode: "32.73", provinceCode: "32" });
  const kaos = await publishedListing(jakarta.client, ids, {
    title: "Kaos Uniqlo Airism Hitam",
    price: 85_000,
    gender: "men",
    condition: "very_good",
  });
  const jeans = await publishedListing(bandung.client, ids, {
    title: "Celana Jeans Levis 501 Vintage",
    description: "Jeans klasik potongan lurus, warna biru pudar, nyaman dipakai.",
    category_id: ids.bottomsCategoryId,
    size_id: ids.bottomsSizeId,
    brand_id: ids.otherBrandId,
    color_id: ids.otherColorId,
    style_ids: [ids.styleIds[2]],
    price: 250_000,
    original_price: null,
    gender: "women",
    condition: "good",
  });
  const kemeja = await publishedListing(jakarta.client, ids, {
    title: "Kemeja Flanel Kotak Merah",
    price: 150_000,
    gender: "unisex",
    condition: "new_with_tags",
  });
  return { jakarta, bandung, kaos, jeans, kemeja };
}

const anonymous = () => new TestClient(harness);

describe("search", () => {
  test("matches keywords, tolerates typos, and ranks by relevance", async () => {
    const { kaos, kemeja } = await seedCatalog();
    const exact = await anonymous().get<SearchBody>("/api/v1/search?q=airism");
    expect(exact.body.data.map((item) => item.id)).toEqual([kaos.id, kemeja.id]);
    expect(exact.body.meta.sort).toBe("relevance");
    expect(exact.headers.get("cache-control")).toContain("public");

    const typo = await anonymous().get<SearchBody>("/api/v1/search?q=uniqlo%20airsim");
    expect(typo.body.data[0]?.id).toBe(kaos.id);

    const byBrand = await anonymous().get<SearchBody>("/api/v1/search?q=zara");
    expect(byBrand.body.data.map((item) => item.title)).toEqual(["Celana Jeans Levis 501 Vintage"]);
  });

  test("applies every filter", async () => {
    const { kaos, jeans, kemeja, bandung } = await seedCatalog();
    const query = async (params: string) =>
      (await anonymous().get<SearchBody>(`/api/v1/search?${params}`)).body.data.map((item) => item.id).sort();
    expect(await query("category=atasan")).toEqual([kaos.id, kemeja.id].sort());
    expect(await query("category=jeans")).toEqual([jeans.id]);
    expect(await query("brand=zara,unknown")).toEqual([jeans.id]);
    expect(await query("gender=men,unisex")).toEqual([kaos.id, kemeja.id].sort());
    expect(await query("condition=good")).toEqual([jeans.id]);
    expect(await query("size=30")).toEqual([jeans.id]);
    expect(await query("province=32")).toEqual([jeans.id]);
    expect(await query("city=31.74")).toEqual([kaos.id, kemeja.id].sort());
    expect(await query("min_price=100000&max_price=200000")).toEqual([kemeja.id]);
    expect(await query(`seller=${bandung.username}`)).toEqual([jeans.id]);
    const [styleSlug] = await harness.sql<
      { slug: string }[]
    >`select slug from styles where id = ${ids.styleIds[2] ?? ""}`;
    expect(await query(`style=${styleSlug?.slug}`)).toEqual([jeans.id]);
    const [colorSlug] = await harness.sql<
      { slug: string }[]
    >`select slug from colors where id = ${ids.otherColorId}`;
    expect(await query(`color=${colorSlug?.slug}`)).toEqual([jeans.id]);
  });

  test("sorts deterministically and paginates", async () => {
    await seedCatalog();
    const prices = async (sort: string) =>
      (await anonymous().get<SearchBody>(`/api/v1/search?sort=${sort}`)).body.data.map((item) => item.price);
    expect(await prices("price_asc")).toEqual([85_000, 150_000, 250_000]);
    expect(await prices("price_desc")).toEqual([250_000, 150_000, 85_000]);
    const newest = await anonymous().get<SearchBody>("/api/v1/search?sort=relevance");
    expect(newest.body.meta.sort).toBe("newest");
    expect(newest.body.data.map((item) => item.price)).toEqual([150_000, 250_000, 85_000]);

    await harness.sql`update products set popularity_score = 10 where price = 85000`;
    expect((await prices("popular"))[0]).toBe(85_000);

    const page = await anonymous().get<SearchBody>("/api/v1/search?sort=price_asc&limit=2&page=2");
    expect(page.body.data.map((item) => item.price)).toEqual([250_000]);
    expect(page.body.meta).toMatchObject({ total: 3, total_pages: 2, page: 2 });
  });

  test("never returns non-public listings and keeps reserved ones visible", async () => {
    const { kaos, jeans, kemeja, bandung } = await seedCatalog();
    await harness.sql`update products set status = 'reserved' where id = ${kaos.id}`;
    await harness.sql`update products set status = 'archived' where id = ${kemeja.id}`;
    await harness.sql`update users set status = 'suspended' where id = ${bandung.userId}`;
    const result = await anonymous().get<SearchBody>("/api/v1/search");
    expect(result.body.data.map((item) => [item.id, item.status])).toEqual([[kaos.id, "reserved"]]);
    expect(jeans.id).toBeDefined();
  });

  test("rejects invalid parameters and ignores unknown ones", async () => {
    const invalid = await anonymous().get<ErrorBody>(
      "/api/v1/search?min_price=500&max_price=100&page=51&gender=alien",
    );
    expect(invalid.status).toBe(422);
    const fields = invalid.body.error.details?.map((detail) => detail.field).sort();
    expect(fields).toContain("page");
    expect(fields).toContain("gender.0");
    const unknown = await anonymous().get<SearchBody>("/api/v1/search?foo=bar");
    expect(unknown.status).toBe(200);
  });

  test("returns filter facets with counts for the current query", async () => {
    await seedCatalog();
    const response = await anonymous().get<{
      data: {
        genders: Array<{ value: string; count: number }>;
        brands: Array<{ value: string; label: string; count: number }>;
        provinces: Array<{ value: string; count: number }>;
        price: { min: number; max: number };
      };
    }>("/api/v1/filters?gender=men");
    expect(response.status).toBe(200);
    expect(response.body.data.genders.map((item) => item.value).sort()).toEqual(["men", "unisex", "women"]);
    expect(response.body.data.brands).toEqual([{ value: "uniqlo", label: "Uniqlo", count: 1 }]);
    expect(response.body.data.price).toEqual({ min: 85_000, max: 85_000 });
  });

  test("marks favorited products for logged-in viewers", async () => {
    const { kaos } = await seedCatalog();
    const viewer = await registerUser(harness);
    await viewer.client.put(`/api/v1/users/me/favorites/${kaos.id}`);
    const result = await viewer.client.get<SearchBody>("/api/v1/search?q=airism");
    expect(result.body.data[0]?.is_favorited).toBe(true);
    expect(result.headers.get("cache-control")).toContain("no-store");
  });
});

describe("sitemap", () => {
  test("lists public products, active categories, brands, and sellers", async () => {
    const { kaos, jakarta } = await seedCatalog();
    const products = await anonymous().get<{ data: Array<{ path: string }>; meta: { total: number } }>(
      "/api/v1/seo/sitemap/products",
    );
    expect(products.body.meta.total).toBe(3);
    expect(products.body.data.map((item) => item.path)).toContain(`/products/${kaos.slug}`);
    const sellers = await anonymous().get<{ data: Array<{ path: string }> }>("/api/v1/seo/sitemap/sellers");
    expect(sellers.body.data.map((item) => item.path)).toContain(`/sellers/${jakarta.username}`);
    const categories = await anonymous().get<{ data: Array<{ path: string }> }>(
      "/api/v1/seo/sitemap/categories",
    );
    expect(categories.body.data.map((item) => item.path)).toContain("/categories/kaos");
  });
});
