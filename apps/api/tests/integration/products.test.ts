import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import * as corpus from "../fixtures/media/corpus";
import {
  createDraft,
  type ListingDetail,
  listingBody,
  type MasterIds,
  makeSeller,
  masterIds,
  publishedListing,
  uploadImage,
} from "../helpers/catalog";
import { type DataBody, type ErrorBody, makeAdmin, registerUser, TestClient } from "../helpers/client";
import { getHarness, type Harness } from "../helpers/harness";

let harness: Harness;
let ids: MasterIds;

beforeAll(async () => {
  harness = await getHarness();
});

beforeEach(async () => {
  await harness.reset();
  ids = await masterIds(harness);
});

function publicKeys(): string[] {
  return harness.storage.keys("public").filter((key) => key.startsWith("products/"));
}

describe("product drafts", () => {
  test("validates listing fields against master data and pricing rules", async () => {
    const { client } = await makeSeller(harness);
    const [parent] = await harness.sql<{ id: string }[]>`select id from categories where slug = 'atasan'`;
    const response = await client.post<ErrorBody>(
      "/api/v1/products",
      listingBody(ids, {
        title: "Pendek",
        category_id: parent?.id,
        size_id: ids.bottomsSizeId,
        original_price: 50_000,
        min_offer_price: 10_000,
        style_ids: [],
      }),
    );
    expect(response.status).toBe(422);
    const fields = response.body.error.details?.map((detail) => detail.field).sort();
    expect(fields).toEqual(["style_ids", "title"]);

    const references = await client.post<ErrorBody>(
      "/api/v1/products",
      listingBody(ids, {
        category_id: parent?.id,
        size_id: ids.bottomsSizeId,
        original_price: 50_000,
        min_offer_price: 10_000,
      }),
    );
    expect(references.status).toBe(422);
    expect(references.body.error.details?.map((detail) => detail.field).sort()).toEqual([
      "category_id",
      "min_offer_price",
      "original_price",
    ]);

    const sizeMismatch = await client.post<ErrorBody>(
      "/api/v1/products",
      listingBody(ids, { size_id: ids.bottomsSizeId }),
    );
    expect(sizeMismatch.body.error.details?.[0]?.field).toBe("size_id");
  });

  test("requires a verified email", async () => {
    const { client } = await registerUser(harness, { verify: false });
    const response = await client.post<ErrorBody>("/api/v1/products", listingBody(ids));
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("EMAIL_NOT_VERIFIED");
  });

  test("creates a draft with a stable random slug", async () => {
    const { client } = await makeSeller(harness);
    const draft = await createDraft(client, ids, { title: "Celana Jorts Y2K Vintage" });
    expect(draft.status).toBe("draft");
    expect(draft.slug).toMatch(/^celana-jorts-y2k-vintage-[0-9a-z]{4}$/);
    const renamed = await client.patch<DataBody<ListingDetail>>(`/api/v1/products/${draft.id}`, {
      title: "Celana Jorts Y2K Biru Muda",
    });
    expect(renamed.body.data.slug).toBe(draft.slug);
    expect(renamed.body.data.title).toBe("Celana Jorts Y2K Biru Muda");
  });
});

describe("publishing", () => {
  test("requires seller activation and at least one photo", async () => {
    const { client } = await registerUser(harness);
    const draft = await createDraft(client, ids);
    const incomplete = await client.post<ErrorBody>(`/api/v1/products/${draft.id}/publish`);
    expect(incomplete.status).toBe(422);
    expect(incomplete.body.error.code).toBe("SELLER_PROFILE_INCOMPLETE");

    const seller = await makeSeller(harness);
    const noPhoto = await createDraft(seller.client, ids);
    const missing = await seller.client.post<ErrorBody>(`/api/v1/products/${noPhoto.id}/publish`);
    expect(missing.body.error.code).toBe("PRODUCT_IMAGE_REQUIRED");
  });

  test("publishes with location copied from the default origin address", async () => {
    const { client } = await makeSeller(harness, { cityCode: "32.73", provinceCode: "32" });
    const listing = await publishedListing(client, ids);
    expect(listing.status).toBe("active");
    expect(listing.location).toEqual({ city: "Bandung", province: "Jawa Barat" });
    const again = await client.post<ErrorBody>(`/api/v1/products/${listing.id}/publish`);
    expect(again.status).toBe(409);
  });

  test("sends listings with blocked keywords to review and lets admin approve", async () => {
    const admin = await registerUser(harness);
    await makeAdmin(harness, admin.userId);
    const keyword = await admin.client.post("/api/v1/admin/blocked-keywords", { keyword: "Replika" });
    expect(keyword.status).toBe(201);

    const { client } = await makeSeller(harness);
    const listing = await publishedListing(client, ids, { title: "Tas REPLIKA kualitas premium" });
    expect(listing.status).toBe("pending_review");
    expect(listing.owner?.moderation_reason).toContain("replika");
    expect((await new TestClient(harness).get(`/api/v1/products/${listing.slug}`)).status).toBe(404);

    const queue = await admin.client.get<{ data: Array<{ id: string }> }>(
      "/api/v1/admin/products?status=pending_review",
    );
    expect(queue.body.data.map((item) => item.id)).toEqual([listing.id]);
    expect((await admin.client.post(`/api/v1/admin/products/${listing.id}/approve`, {})).status).toBe(200);
    const visible = await new TestClient(harness).get<DataBody<ListingDetail>>(
      `/api/v1/products/${listing.slug}`,
    );
    expect(visible.body.data.status).toBe("active");

    const edited = await client.patch<DataBody<ListingDetail>>(`/api/v1/products/${listing.id}`, {
      description: "Ini barang replika tapi kualitas bagus sekali.",
    });
    expect(edited.body.data.status).toBe("pending_review");

    const audits = await harness.sql<
      { action: string }[]
    >`select action from admin_audit_logs order by created_at`;
    expect(audits.map((row) => row.action)).toEqual(["keyword.create", "product.approve"]);
  });
});

describe("product images", () => {
  test("stores three WebP variants per photo and enforces the photo limit", async () => {
    const { client } = await makeSeller(harness);
    const draft = await createDraft(client, ids);
    const first = await uploadImage(client, draft.id);
    expect(first.status).toBe(201);
    const image = first.body.data.images[0];
    expect(image?.thumb).toMatch(/^http:\/\/cdn\.test\/public-media\/products\/.+\/thumb\.webp$/);
    expect(publicKeys()).toHaveLength(3);
    for (const key of publicKeys()) {
      expect(harness.storage.buckets.public.get(key)?.contentType).toBe("image/webp");
    }
    await harness.sql`update media_objects set created_at = created_at`;
    for (let index = 1; index < 10; index += 1) {
      expect((await uploadImage(client, draft.id, await corpus.validPng(400, 400))).status).toBe(201);
    }
    const over = await uploadImage(client, draft.id);
    expect(over.status).toBe(422);
    expect((over.body as unknown as ErrorBody).error.code).toBe("PRODUCT_IMAGE_LIMIT");
    expect(publicKeys()).toHaveLength(30);
  });

  test("rejects dangerous uploads before storing anything", async () => {
    const { client } = await makeSeller(harness);
    const draft = await createDraft(client, ids);
    const cases: Array<[Uint8Array, number, string]> = [
      [corpus.htmlRenamed(), 415, "UNSUPPORTED_FILE_TYPE"],
      [corpus.svgWithScript(), 415, "UNSUPPORTED_FILE_TYPE"],
      [await corpus.animatedWebp(), 422, "IMAGE_ANIMATED"],
      [corpus.decompressionBombPng(), 422, "IMAGE_TOO_MANY_PIXELS"],
      [await corpus.truncatedJpeg(), 422, "IMAGE_INVALID"],
      [corpus.oversizedFile(), 413, "FILE_TOO_LARGE"],
    ];
    for (const [bytes, status, code] of cases) {
      const response = await uploadImage(client, draft.id, bytes);
      expect(response.status).toBe(status);
      expect((response.body as unknown as ErrorBody).error.code).toBe(code);
    }
    expect(publicKeys()).toHaveLength(0);
    const [count] = await harness.sql<{ total: number }[]>`select count(*)::int as total from media_objects`;
    expect(count?.total).toBe(0);
  });

  test("requires multipart with a single file", async () => {
    const { client } = await makeSeller(harness);
    const draft = await createDraft(client, ids);
    const json = await client.post<ErrorBody>(`/api/v1/products/${draft.id}/images`, { file: "x" });
    expect(json.status).toBe(415);
    expect(json.body.error.code).toBe("UNSUPPORTED_FILE_TYPE");
    const form = new FormData();
    const bytes = new Uint8Array(await corpus.validJpeg(400, 400));
    form.append("file", new File([bytes], "a.jpg"));
    form.append("file", new File([bytes], "b.jpg"));
    const many = await client.request<ErrorBody>("POST", `/api/v1/products/${draft.id}/images`, { form });
    expect(many.body.error.code).toBe("TOO_MANY_FILES");
  });

  test("replacing or deleting a photo removes the old objects permanently", async () => {
    const { client } = await makeSeller(harness);
    const listing = await publishedListing(client, ids);
    const second = await uploadImage(client, listing.id, await corpus.validPng(500, 500));
    const [firstImage, secondImage] = second.body.data.images;
    if (!firstImage || !secondImage) throw new Error("images missing");
    const oldKeys = publicKeys().filter((key) =>
      firstImage.thumb.includes(key.replace(/\/thumb\.webp$/, "")),
    );
    expect(oldKeys.length).toBeGreaterThan(0);

    const replaced = await uploadImage(
      client,
      listing.id,
      await corpus.validWebp(600, 600),
      `/api/v1/products/${listing.id}/images/${firstImage.id}`,
      "PUT",
    );
    expect(replaced.status).toBe(200);
    expect(replaced.body.data.images[0]?.id).toBe(firstImage.id);
    expect(replaced.body.data.images[0]?.thumb).not.toBe(firstImage.thumb);
    expect(publicKeys()).toHaveLength(6);
    for (const key of oldKeys) expect(harness.storage.keys("public")).not.toContain(key);

    const reordered = await client.patch<DataBody<ListingDetail>>(
      `/api/v1/products/${listing.id}/images/order`,
      {
        image_ids: [secondImage.id, firstImage.id],
      },
    );
    expect(reordered.body.data.images.map((image) => image.id)).toEqual([secondImage.id, firstImage.id]);
    const invalidOrder = await client.patch<ErrorBody>(`/api/v1/products/${listing.id}/images/order`, {
      image_ids: [secondImage.id],
    });
    expect(invalidOrder.status).toBe(422);

    const removed = await client.delete<DataBody<ListingDetail>>(
      `/api/v1/products/${listing.id}/images/${secondImage.id}`,
    );
    expect(removed.body.data.images).toHaveLength(1);
    expect(removed.body.data.images[0]?.position).toBe(0);
    expect(publicKeys()).toHaveLength(3);
    const last = await client.delete<ErrorBody>(`/api/v1/products/${listing.id}/images/${firstImage.id}`);
    expect(last.body.error.code).toBe("PRODUCT_IMAGE_REQUIRED");
  });

  test("retries storage deletes through the job queue when storage fails", async () => {
    const { client } = await makeSeller(harness);
    const draft = await createDraft(client, ids);
    const upload = await uploadImage(client, draft.id);
    const image = upload.body.data.images[0];
    harness.storage.failDeletes = true;
    expect((await client.delete(`/api/v1/products/${draft.id}/images/${image?.id}`)).status).toBe(200);
    expect(publicKeys()).toHaveLength(3);
    expect(harness.queue.find("media.delete-objects")).toHaveLength(1);
    harness.storage.failDeletes = false;
    await harness.queue.drain("media.delete-objects");
    expect(publicKeys()).toHaveLength(0);
    const [count] = await harness.sql<{ total: number }[]>`select count(*)::int as total from media_objects`;
    expect(count?.total).toBe(0);
  });
});

describe("edit, archive, and delete rules", () => {
  test("blocks edits on reserved listings and expires pending offers on price change", async () => {
    const seller = await makeSeller(harness);
    const buyer = await registerUser(harness);
    const listing = await publishedListing(seller.client, ids);
    const [conversation] = await harness.sql<{ id: string }[]>`
      insert into conversations (id, product_id, buyer_id, seller_id)
      values (gen_random_uuid(), ${listing.id}, ${buyer.userId}, ${seller.userId}) returning id`;
    await harness.sql`
      insert into price_offers (id, conversation_id, product_id, buyer_id, seller_id, offered_by, amount, status, expires_at)
      values (gen_random_uuid(), ${conversation?.id ?? ""}, ${listing.id}, ${buyer.userId}, ${seller.userId}, ${buyer.userId}, 70000, 'pending', now() + interval '1 day')`;
    const repriced = await seller.client.patch<DataBody<ListingDetail>>(`/api/v1/products/${listing.id}`, {
      price: 80_000,
    });
    expect(repriced.body.data.price).toBe(80_000);
    const [offer] = await harness.sql<{ status: string }[]>`select status from price_offers`;
    expect(offer?.status).toBe("expired");

    const deleted = await seller.client.delete<ErrorBody>(`/api/v1/products/${listing.id}`);
    expect(deleted.status).toBe(409);
    expect(deleted.body.error.code).toBe("PRODUCT_HAS_CONVERSATIONS");

    await harness.sql`update products set status = 'reserved' where id = ${listing.id}`;
    const blocked = await seller.client.patch<ErrorBody>(`/api/v1/products/${listing.id}`, { price: 75_000 });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe("PRODUCT_NOT_EDITABLE");
    const archive = await seller.client.post<ErrorBody>(`/api/v1/products/${listing.id}/archive`);
    expect(archive.status).toBe(409);
  });

  test("archives, unarchives to draft, and deletes listings with their photos", async () => {
    const { client } = await makeSeller(harness);
    const listing = await publishedListing(client, ids);
    const archived = await client.post<DataBody<ListingDetail>>(`/api/v1/products/${listing.id}/archive`);
    expect(archived.body.data.status).toBe("archived");
    expect((await new TestClient(harness).get(`/api/v1/products/${listing.slug}`)).status).toBe(404);
    const restored = await client.post<DataBody<ListingDetail>>(`/api/v1/products/${listing.id}/unarchive`);
    expect(restored.body.data.status).toBe("draft");
    expect(publicKeys()).toHaveLength(3);
    expect((await client.delete(`/api/v1/products/${listing.id}`)).status).toBe(200);
    expect(publicKeys()).toHaveLength(0);
    expect((await client.get(`/api/v1/users/me/products/${listing.id}`)).status).toBe(404);
  });

  test("other users cannot modify a listing", async () => {
    const owner = await makeSeller(harness);
    const other = await makeSeller(harness);
    const listing = await publishedListing(owner.client, ids);
    expect((await other.client.patch(`/api/v1/products/${listing.id}`, { price: 1000 })).status).toBe(404);
    expect((await other.client.delete(`/api/v1/products/${listing.id}`)).status).toBe(404);
    expect((await uploadImage(other.client, listing.id)).status).toBe(404);
  });
});

describe("public product pages", () => {
  test("shows sold products with indexability based on the sold window", async () => {
    const { client } = await makeSeller(harness);
    const listing = await publishedListing(client, ids);
    await harness.sql`update products set status = 'sold', sold_at = now() - interval '10 days' where id = ${listing.id}`;
    const recent = await new TestClient(harness).get<DataBody<ListingDetail & { indexable: boolean }>>(
      `/api/v1/products/${listing.slug}`,
    );
    expect(recent.status).toBe(200);
    expect(recent.body.data.status).toBe("sold");
    expect(recent.body.data.indexable).toBe(true);
    expect(recent.headers.get("cache-control")).toContain("public");
    await harness.sql`update products set sold_at = now() - interval '120 days' where id = ${listing.id}`;
    const old = await new TestClient(harness).get<DataBody<{ indexable: boolean }>>(
      `/api/v1/products/${listing.slug}`,
    );
    expect(old.body.data.indexable).toBe(false);
  });

  test("hides drafts from the public but not from the owner", async () => {
    const { client } = await makeSeller(harness);
    const draft = await createDraft(client, ids);
    expect((await new TestClient(harness).get(`/api/v1/products/${draft.slug}`)).status).toBe(404);
    const own = await client.get<DataBody<{ is_owner: boolean; owner: unknown }>>(
      `/api/v1/products/${draft.slug}`,
    );
    expect(own.status).toBe(200);
    expect(own.body.data.is_owner).toBe(true);
    expect(own.body.data.owner).not.toBeNull();
  });

  test("counts views except for the owner and bots", async () => {
    const { client } = await makeSeller(harness);
    const listing = await publishedListing(client, ids);
    const visitor = new TestClient(harness);
    const ua = { "user-agent": "Mozilla/5.0 (iPhone)" };
    const counted = await visitor.post<DataBody<{ counted: boolean }>>(
      `/api/v1/products/${listing.id}/views`,
      undefined,
      {
        headers: ua,
      },
    );
    expect(counted.body.data.counted).toBe(true);
    const bot = await visitor.post<DataBody<{ counted: boolean }>>(
      `/api/v1/products/${listing.id}/views`,
      undefined,
      {
        headers: { "user-agent": "Googlebot/2.1" },
      },
    );
    expect(bot.body.data.counted).toBe(false);
    const own = await client.post<DataBody<{ counted: boolean }>>(
      `/api/v1/products/${listing.id}/views`,
      undefined,
      {
        headers: ua,
      },
    );
    expect(own.body.data.counted).toBe(false);
    const [row] = await harness.sql<{ view_count: number; popularity_score: number }[]>`
      select view_count, popularity_score from products where id = ${listing.id}`;
    expect(row).toEqual({ view_count: 1, popularity_score: 1 });
  });

  test("updates listing locations when the default origin address changes", async () => {
    const { client, username } = await makeSeller(harness);
    const listing = await publishedListing(client, ids);
    const before = await new TestClient(harness).get<DataBody<{ city: string | null }>>(
      `/api/v1/sellers/${username}`,
    );
    expect(before.body.data.city).toBe("Jakarta Selatan");
    harness.queue.clear();
    const created = await client.post<DataBody<{ id: string }>>("/api/v1/users/me/addresses", {
      label: "Gudang",
      recipient_name: "Penjual",
      phone: "081234567890",
      province_code: "32",
      city_code: "32.73",
      district: "Coblong",
      postal_code: "40132",
      full_address: "Jl. Dago No. 1, Bandung",
      is_default_origin: true,
    });
    expect(created.status).toBe(201);
    const after = await new TestClient(harness).get<DataBody<{ city: string | null }>>(
      `/api/v1/sellers/${username}`,
    );
    expect(after.body.data.city).toBe("Bandung");
    expect(harness.queue.find("product.update-location")).toHaveLength(1);
    await harness.queue.drain("product.update-location");
    const detail = await new TestClient(harness).get<DataBody<ListingDetail>>(
      `/api/v1/products/${listing.slug}`,
    );
    expect(detail.body.data.location.city).toBe("Bandung");
    expect(detail.body.data.seller_profile.city).toBe("Bandung");
  });

  test("shows the regency prefix and no city without an origin address", async () => {
    const regency = await makeSeller(harness, { cityCode: "32.04", provinceCode: "32" });
    const profile = await new TestClient(harness).get<DataBody<{ city: string | null }>>(
      `/api/v1/sellers/${regency.username}`,
    );
    expect(profile.body.data.city).toBe("Kab. Bandung");
    await harness.sql`delete from user_addresses where user_id = ${regency.userId}`;
    const bare = await new TestClient(harness).get<DataBody<{ city: string | null }>>(
      `/api/v1/sellers/${regency.username}`,
    );
    expect(bare.body.data.city).toBeNull();
  });
});

describe("my products", () => {
  test("lists own listings filtered by status", async () => {
    const { client } = await makeSeller(harness);
    await publishedListing(client, ids);
    await createDraft(client, ids, { title: "Kemeja Flanel Kotak Merah" });
    const all = await client.get<{
      data: Array<{ status: string; image_count: number }>;
      meta: { total: number };
    }>("/api/v1/users/me/products");
    expect(all.body.meta.total).toBe(2);
    const drafts = await client.get<{ data: Array<{ status: string }> }>(
      "/api/v1/users/me/products?status=draft",
    );
    expect(drafts.body.data.map((item) => item.status)).toEqual(["draft"]);
  });
});
