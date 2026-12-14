import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { createDraft, makeSeller, masterIds, publishedListing } from "../helpers/catalog";
import { type DataBody, type ErrorBody, TestClient } from "../helpers/client";
import { getHarness, type Harness } from "../helpers/harness";

let harness: Harness;

beforeAll(async () => {
  harness = await getHarness();
});

beforeEach(async () => {
  await harness.reset();
});

type CategoryNode = { slug: string; size_group: string | null; children: CategoryNode[] };

describe("master data", () => {
  test("returns the category tree with public cache headers", async () => {
    const response = await new TestClient(harness).get<DataBody<CategoryNode[]>>("/api/v1/categories");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("public, max-age=60, stale-while-revalidate=300");
    expect(response.body.data).toHaveLength(8);
    for (const parent of response.body.data) {
      expect(parent.children.length).toBeGreaterThan(0);
    }
  });

  test("hides inactive categories", async () => {
    const before = await new TestClient(harness).get<DataBody<CategoryNode[]>>("/api/v1/categories");
    const target = before.body.data[0]?.children[0];
    await harness.sql`update categories set is_active = false where slug = ${target?.slug ?? ""}`;
    const after = await new TestClient(harness).get<DataBody<CategoryNode[]>>("/api/v1/categories");
    const slugs = after.body.data.flatMap((parent) => parent.children.map((child) => child.slug));
    expect(slugs).not.toContain(target?.slug);
  });

  test("autocompletes active brands only", async () => {
    await harness.sql`
      insert into brands (id, name, normalized_name, slug, status)
      values (gen_random_uuid(), 'Zaraku Lokal', 'zarakulokal', 'zaraku-lokal', 'pending')
    `;
    const response = await new TestClient(harness).get<DataBody<Array<{ name: string }>>>(
      "/api/v1/brands?q=zara",
    );
    expect(response.status).toBe(200);
    const names = response.body.data.map((brand) => brand.name);
    expect(names[0]).toBe("Zara");
    expect(names).not.toContain("Zaraku Lokal");
  });

  test("lists popular brands by public listing count without Unbranded", async () => {
    const ids = await masterIds(harness);
    const seller = await makeSeller(harness);
    const [unbranded] = await harness.sql<{ id: string }[]>`select id from brands where slug = 'unbranded'`;
    await publishedListing(seller.client, ids, { brand_id: ids.otherBrandId });
    await publishedListing(seller.client, ids, { brand_id: ids.otherBrandId });
    await publishedListing(seller.client, ids, { brand_id: ids.brandId });
    await publishedListing(seller.client, ids, { brand_id: unbranded?.id });
    await publishedListing(seller.client, ids, { brand_id: unbranded?.id });
    await publishedListing(seller.client, ids, { brand_id: unbranded?.id });
    await createDraft(seller.client, ids, { brand_id: ids.brandId });
    await createDraft(seller.client, ids, { brand_id: ids.brandId });

    const response = await new TestClient(harness).get<DataBody<Array<{ slug: string }>>>(
      "/api/v1/brands?sort=popular&limit=10",
    );
    expect(response.status).toBe(200);
    expect(response.body.data.map((brand) => brand.slug)).toEqual(["zara", "uniqlo"]);

    const search = await new TestClient(harness).get<DataBody<Array<{ name: string }>>>(
      "/api/v1/brands?sort=popular&q=zara",
    );
    expect(search.body.data[0]?.name).toBe("Zara");
  });

  test("lists styles, sizes by group, and colors", async () => {
    const client = new TestClient(harness);
    const styles = await client.get<DataBody<unknown[]>>("/api/v1/styles");
    expect(styles.body.data.length).toBeGreaterThanOrEqual(10);
    const shoes = await client.get<DataBody<Array<{ size_group: string }>>>("/api/v1/sizes?group=shoes");
    expect(shoes.body.data.length).toBeGreaterThan(0);
    expect(shoes.body.data.every((size) => size.size_group === "shoes")).toBe(true);
    const badGroup = await client.get<ErrorBody>("/api/v1/sizes?group=hats");
    expect(badGroup.status).toBe(422);
    const colors = await client.get<DataBody<Array<{ hex: string }>>>("/api/v1/colors");
    expect(colors.body.data).toHaveLength(14);
    expect(colors.body.data.every((color) => /^#[0-9A-Fa-f]{6}$/.test(color.hex))).toBe(true);
  });

  test("lists provinces and cities with display names", async () => {
    const client = new TestClient(harness);
    const provinces = await client.get<DataBody<Array<{ code: string; name: string }>>>(
      "/api/v1/locations/provinces",
    );
    expect(provinces.body.data).toHaveLength(38);
    const cities = await client.get<DataBody<Array<{ name: string; type: string; display_name: string }>>>(
      "/api/v1/locations/provinces/32/cities",
    );
    expect(cities.status).toBe(200);
    const bandung = cities.body.data.filter((city) => city.name === "Bandung");
    expect(bandung.map((city) => city.display_name).sort()).toEqual(["Bandung", "Kab. Bandung"]);
    const missing = await client.get<ErrorBody>("/api/v1/locations/provinces/99/cities");
    expect(missing.status).toBe(404);
  });
});

describe("legal documents", () => {
  test("returns the active version", async () => {
    const client = new TestClient(harness);
    const response =
      await client.get<DataBody<{ type: string; version: number; published_at: string }>>(
        "/api/v1/legal/terms",
      );
    expect(response.status).toBe(200);
    expect(response.body.data.version).toBe(1);
    expect(response.body.data.published_at).toEndWith("+07:00");
    const invalid = await client.get<ErrorBody>("/api/v1/legal/cookies");
    expect(invalid.status).toBe(422);
  });
});
