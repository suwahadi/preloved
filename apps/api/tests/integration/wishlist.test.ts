import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { type MasterIds, makeSeller, masterIds, publishedListing } from "../helpers/catalog";
import { type DataBody, type ErrorBody, makeAdmin, registerUser, TestClient } from "../helpers/client";
import { getHarness, type Harness } from "../helpers/harness";

let harness: Harness;
let ids: MasterIds;

type FavoriteState = { favorited: boolean; favorite_count: number };

beforeAll(async () => {
  harness = await getHarness();
});

beforeEach(async () => {
  await harness.reset();
  ids = await masterIds(harness);
});

async function productCounts(productId: string) {
  const [row] = await harness.sql<{ favorite_count: number; popularity_score: number }[]>`
    select favorite_count, popularity_score from products where id = ${productId}`;
  return row;
}

describe("favorites", () => {
  test("are idempotent and keep counters accurate", async () => {
    const seller = await makeSeller(harness);
    const listing = await publishedListing(seller.client, ids);
    const buyer = await registerUser(harness, { verify: false });
    const first = await buyer.client.put<DataBody<FavoriteState>>(`/api/v1/users/me/favorites/${listing.id}`);
    const second = await buyer.client.put<DataBody<FavoriteState>>(
      `/api/v1/users/me/favorites/${listing.id}`,
    );
    expect(first.body.data).toMatchObject({ favorited: true, favorite_count: 1 });
    expect(second.body.data.favorite_count).toBe(1);
    const list = await buyer.client.get<{ data: Array<{ id: string; is_favorited: boolean }> }>(
      "/api/v1/users/me/favorites",
    );
    expect(list.body.data.map((item) => [item.id, item.is_favorited])).toEqual([[listing.id, true]]);
    const removed = await buyer.client.delete<DataBody<FavoriteState>>(
      `/api/v1/users/me/favorites/${listing.id}`,
    );
    const again = await buyer.client.delete<DataBody<FavoriteState>>(
      `/api/v1/users/me/favorites/${listing.id}`,
    );
    expect(removed.body.data).toMatchObject({ favorited: false, favorite_count: 0 });
    expect(again.body.data.favorite_count).toBe(0);
    expect(await productCounts(listing.id)).toEqual({ favorite_count: 0, popularity_score: 0 });
  });

  test("count stays exact under parallel requests", async () => {
    const seller = await makeSeller(harness);
    const listing = await publishedListing(seller.client, ids);
    const buyers = await Promise.all(Array.from({ length: 8 }, () => registerUser(harness)));
    await Promise.all(
      buyers.flatMap((buyer) => [
        buyer.client.put(`/api/v1/users/me/favorites/${listing.id}`),
        buyer.client.put(`/api/v1/users/me/favorites/${listing.id}`),
      ]),
    );
    expect(await productCounts(listing.id)).toEqual({ favorite_count: 8, popularity_score: 8 });
    await Promise.all(
      buyers.slice(0, 3).map((buyer) => buyer.client.delete(`/api/v1/users/me/favorites/${listing.id}`)),
    );
    expect(await productCounts(listing.id)).toEqual({ favorite_count: 5, popularity_score: 5 });
  });

  test("cannot favorite non-public listings", async () => {
    const seller = await makeSeller(harness);
    const listing = await publishedListing(seller.client, ids);
    await harness.sql`update products set status = 'archived' where id = ${listing.id}`;
    const buyer = await registerUser(harness);
    const response = await buyer.client.put<ErrorBody>(`/api/v1/users/me/favorites/${listing.id}`);
    expect(response.status).toBe(404);
  });
});

describe("sellers and follows", () => {
  test("shows a public profile with stats, follow state, and a feed", async () => {
    const seller = await makeSeller(harness);
    const older = await publishedListing(seller.client, ids, { title: "Kemeja Linen Putih Bersih" });
    const newer = await publishedListing(seller.client, ids, { title: "Kaos Polos Abu Tebal" });
    const fan = await registerUser(harness);

    const profile = await new TestClient(harness).get<
      DataBody<{ active_listing_count: number; follower_count: number; is_following: boolean }>
    >(`/api/v1/sellers/${seller.username}`);
    expect(profile.body.data).toMatchObject({
      active_listing_count: 2,
      follower_count: 0,
      is_following: false,
    });

    const followed = await fan.client.put<DataBody<{ following: boolean; follower_count: number }>>(
      `/api/v1/sellers/${seller.username}/follow`,
    );
    expect(followed.body.data).toEqual({ following: true, follower_count: 1 });
    await fan.client.put(`/api/v1/sellers/${seller.username}/follow`);
    const self = await seller.client.put<ErrorBody>(`/api/v1/sellers/${seller.username}/follow`);
    expect(self.body.error.code).toBe("CANNOT_FOLLOW_SELF");

    const following = await fan.client.get<{
      data: Array<{ username: string; active_listing_count: number }>;
    }>("/api/v1/users/me/following");
    expect(following.body.data).toMatchObject([{ username: seller.username, active_listing_count: 2 }]);

    const firstPage = await fan.client.get<{
      data: Array<{ id: string }>;
      meta: { next_cursor: string | null };
    }>("/api/v1/users/me/feed?limit=1");
    expect(firstPage.body.data.map((item) => item.id)).toEqual([newer.id]);
    expect(firstPage.body.meta.next_cursor).not.toBeNull();
    const secondPage = await fan.client.get<{
      data: Array<{ id: string }>;
      meta: { next_cursor: string | null };
    }>(`/api/v1/users/me/feed?limit=1&cursor=${firstPage.body.meta.next_cursor}`);
    expect(secondPage.body.data.map((item) => item.id)).toEqual([older.id]);
    expect(secondPage.body.meta.next_cursor).toBeNull();

    const products = await new TestClient(harness).get<{ data: Array<{ id: string }> }>(
      `/api/v1/sellers/${seller.username}/products`,
    );
    expect(products.body.data.map((item) => item.id)).toEqual([newer.id, older.id]);
    const reviews = await new TestClient(harness).get<{ data: unknown[]; meta: { total: number } }>(
      `/api/v1/sellers/${seller.username}/reviews`,
    );
    expect(reviews.body.meta.total).toBe(0);

    await fan.client.delete(`/api/v1/sellers/${seller.username}/follow`);
    const after = await fan.client.get<DataBody<{ is_following: boolean; follower_count: number }>>(
      `/api/v1/sellers/${seller.username}`,
    );
    expect(after.body.data).toMatchObject({ is_following: false, follower_count: 0 });
  });

  test("hides suspended sellers", async () => {
    const seller = await makeSeller(harness);
    await harness.sql`update users set status = 'suspended' where id = ${seller.userId}`;
    expect((await new TestClient(harness).get(`/api/v1/sellers/${seller.username}`)).status).toBe(404);
  });

  test("shows the vacation label on cards and profiles", async () => {
    const seller = await makeSeller(harness);
    await publishedListing(seller.client, ids);
    const ends = new Date(Date.now() + 5 * 24 * 60 * 60_000).toISOString();
    const set = await seller.client.patch<DataBody<{ on_vacation: boolean }>>("/api/v1/users/me/vacation", {
      starts_at: new Date(Date.now() - 60_000).toISOString(),
      ends_at: ends,
    });
    expect(set.body.data.on_vacation).toBe(true);
    const search = await new TestClient(harness).get<{
      data: Array<{ seller: { on_vacation: boolean; vacation_ends_at: string | null } }>;
    }>("/api/v1/search");
    expect(search.body.data[0]?.seller.on_vacation).toBe(true);
    expect(search.body.data[0]?.seller.vacation_ends_at).toMatch(/\+07:00$/);

    const tooLong = await seller.client.patch<ErrorBody>("/api/v1/users/me/vacation", {
      starts_at: new Date().toISOString(),
      ends_at: new Date(Date.now() + 61 * 24 * 60 * 60_000).toISOString(),
    });
    expect(tooLong.status).toBe(422);
    const cleared = await seller.client.patch<DataBody<{ on_vacation: boolean }>>(
      "/api/v1/users/me/vacation",
      {
        starts_at: null,
        ends_at: null,
      },
    );
    expect(cleared.body.data.on_vacation).toBe(false);
  });
});

describe("brands", () => {
  test("suggests pending brands, dedupes by normalized name, and lets admin merge", async () => {
    const seller = await makeSeller(harness);
    const suggested = await seller.client.post<DataBody<{ id: string; status: string; slug: string }>>(
      "/api/v1/brands/suggest",
      { name: "Thrift Lokal" },
    );
    expect(suggested.body.data.status).toBe("pending");
    const duplicate = await seller.client.post<DataBody<{ id: string }>>("/api/v1/brands/suggest", {
      name: "thrift-lokal",
    });
    expect(duplicate.body.data.id).toBe(suggested.body.data.id);
    const existing = await seller.client.post<DataBody<{ id: string; status: string }>>(
      "/api/v1/brands/suggest",
      {
        name: "UNIQLO",
      },
    );
    expect(existing.body.data).toMatchObject({ id: ids.brandId, status: "active" });

    const listing = await publishedListing(seller.client, ids, { brand_id: suggested.body.data.id });
    const card = await new TestClient(harness).get<{ data: Array<{ brand: { is_verified: boolean } }> }>(
      "/api/v1/search",
    );
    expect(card.body.data[0]?.brand.is_verified).toBe(false);
    const autocomplete = await new TestClient(harness).get<{ data: Array<{ slug: string }> }>(
      "/api/v1/brands?q=thrift",
    );
    expect(autocomplete.body.data).toHaveLength(0);

    const admin = await registerUser(harness);
    await makeAdmin(harness, admin.userId);
    const queue = await admin.client.get<{ data: Array<{ id: string }> }>(
      "/api/v1/admin/brands?status=pending",
    );
    expect(queue.body.data.map((brand) => brand.id)).toEqual([suggested.body.data.id]);
    const merged = await admin.client.post<DataBody<{ products_moved: number }>>(
      `/api/v1/admin/brands/${suggested.body.data.id}/merge`,
      { target_id: ids.otherBrandId, reason: "Duplikat brand" },
    );
    expect(merged.body.data.products_moved).toBe(1);
    const moved = await new TestClient(harness).get<DataBody<{ brand: { slug: string } }>>(
      `/api/v1/products/${listing.slug}`,
    );
    expect(moved.body.data.brand.slug).toBe("zara");
    const redirect = await new TestClient(harness).get<DataBody<{ to_path: string }>>(
      `/api/v1/seo/redirect?path=/brands/${suggested.body.data.slug}`,
    );
    expect(redirect.body.data.to_path).toBe("/brands/zara");
    const afterMerge = await seller.client.post<DataBody<{ id: string }>>("/api/v1/brands/suggest", {
      name: "Thrift Lokal",
    });
    expect(afterMerge.body.data.id).toBe(ids.otherBrandId);
  });

  test("non-admins cannot moderate", async () => {
    const user = await registerUser(harness);
    expect((await user.client.get("/api/v1/admin/brands")).status).toBe(403);
    expect((await user.client.post("/api/v1/admin/blocked-keywords", { keyword: "abc" })).status).toBe(403);
  });
});

describe("admin takedown", () => {
  test("rejects a live listing with a reason and audit log", async () => {
    const seller = await makeSeller(harness);
    const listing = await publishedListing(seller.client, ids);
    const admin = await registerUser(harness);
    await makeAdmin(harness, admin.userId);
    const missingReason = await admin.client.post<ErrorBody>(
      `/api/v1/admin/products/${listing.id}/reject`,
      {},
    );
    expect(missingReason.status).toBe(422);
    const rejected = await admin.client.post(`/api/v1/admin/products/${listing.id}/reject`, {
      reason: "Barang terlarang",
    });
    expect(rejected.status).toBe(200);
    expect((await new TestClient(harness).get(`/api/v1/products/${listing.slug}`)).status).toBe(404);
    const own = await seller.client.get<DataBody<{ status: string; owner: { moderation_reason: string } }>>(
      `/api/v1/users/me/products/${listing.id}`,
    );
    expect(own.body.data.status).toBe("rejected");
    expect(own.body.data.owner.moderation_reason).toBe("Barang terlarang");
    const [audit] = await harness.sql<{ action: string; reason: string }[]>`
      select action, reason from admin_audit_logs where target_id = ${listing.id}`;
    expect(audit).toEqual({ action: "product.reject", reason: "Barang terlarang" });
  });
});
