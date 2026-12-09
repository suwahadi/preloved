import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import * as corpus from "../fixtures/media/corpus";
import { type DataBody, type ErrorBody, registerUser } from "../helpers/client";
import { getHarness, type Harness } from "../helpers/harness";

let harness: Harness;

beforeAll(async () => {
  harness = await getHarness();
});

beforeEach(async () => {
  await harness.reset();
});

type Address = {
  id: string;
  is_default_shipping: boolean;
  is_default_origin: boolean;
  city: { display_name: string };
};

const addressBody = (overrides: Record<string, unknown> = {}) => ({
  label: "Rumah",
  recipient_name: "Budi Santoso",
  phone: "0812 3456 7890",
  province_code: "31",
  city_code: "31.74",
  district: "Kebayoran Baru",
  postal_code: "12110",
  full_address: "Jl. Senopati No. 10, RT 01/RW 02",
  ...overrides,
});

describe("addresses", () => {
  test("first address becomes default and defaults stay unique", async () => {
    const { client } = await registerUser(harness);
    const first = await client.post<DataBody<Address>>("/api/v1/users/me/addresses", addressBody());
    expect(first.body.data).toMatchObject({ is_default_shipping: true, is_default_origin: true });
    expect(first.body.data.city.display_name).toBe("Jakarta Selatan");
    const second = await client.post<DataBody<Address>>(
      "/api/v1/users/me/addresses",
      addressBody({ label: "Kantor", province_code: "32", city_code: "32.04", is_default_shipping: true }),
    );
    expect(second.body.data.is_default_shipping).toBe(true);
    expect(second.body.data.city.display_name).toBe("Kab. Bandung");
    const list = await client.get<DataBody<Address[]>>("/api/v1/users/me/addresses");
    expect(list.body.data.filter((address) => address.is_default_shipping)).toHaveLength(1);
    expect(list.body.data.filter((address) => address.is_default_origin)).toHaveLength(1);

    const unset = await client.patch<ErrorBody>(`/api/v1/users/me/addresses/${second.body.data.id}`, {
      is_default_shipping: false,
    });
    expect(unset.status).toBe(422);
    const mismatch = await client.post<ErrorBody>(
      "/api/v1/users/me/addresses",
      addressBody({ province_code: "32", city_code: "31.74" }),
    );
    expect(mismatch.body.error.details?.[0]?.field).toBe("city_code");

    const other = await registerUser(harness);
    expect((await other.client.delete(`/api/v1/users/me/addresses/${first.body.data.id}`)).status).toBe(404);
    expect((await client.delete(`/api/v1/users/me/addresses/${first.body.data.id}`)).status).toBe(200);
  });

  test("seller readiness flag follows profile and origin address", async () => {
    const { client } = await registerUser(harness);
    const before = await client.get<DataBody<{ flags: { seller_ready: boolean } }>>("/api/v1/auth/me");
    expect(before.body.data.flags.seller_ready).toBe(false);
    await client.patch("/api/v1/users/me", { username: "toko_budi", phone: "081234567890" });
    await client.post("/api/v1/users/me/addresses", addressBody());
    const after = await client.get<DataBody<{ flags: { seller_ready: boolean } }>>("/api/v1/auth/me");
    expect(after.body.data.flags.seller_ready).toBe(true);
  });
});

describe("avatar", () => {
  test("uploads WebP variants, replaces the old avatar, and deletes it", async () => {
    const { client, userId } = await registerUser(harness);
    const upload = async () => {
      const form = new FormData();
      form.append("file", new File([new Uint8Array(await corpus.validPng(500, 500))], "me.png"));
      return client.request<DataBody<{ avatar_url: string | null }>>("PUT", "/api/v1/users/me/avatar", {
        form,
      });
    };
    const first = await upload();
    expect(first.status).toBe(200);
    expect(first.body.data.avatar_url).toMatch(new RegExp(`/avatars/${userId}/.+/thumb\\.webp$`));
    const firstKeys = harness.storage.keys("public");
    expect(firstKeys).toHaveLength(3);
    const second = await upload();
    expect(second.body.data.avatar_url).not.toBe(first.body.data.avatar_url);
    const secondKeys = harness.storage.keys("public");
    expect(secondKeys).toHaveLength(3);
    for (const key of firstKeys) expect(secondKeys).not.toContain(key);
    const removed = await client.delete<DataBody<{ avatar_url: string | null }>>("/api/v1/users/me/avatar");
    expect(removed.body.data.avatar_url).toBeNull();
    expect(harness.storage.keys("public")).toHaveLength(0);
  });

  test("requires a verified email to upload", async () => {
    const { client } = await registerUser(harness, { verify: false });
    const form = new FormData();
    form.append("file", new File([new Uint8Array(await corpus.validPng(400, 400))], "me.png"));
    const response = await client.request<ErrorBody>("PUT", "/api/v1/users/me/avatar", { form });
    expect(response.status).toBe(403);
  });
});

describe("orphan sweep", () => {
  test("removes unknown objects, pending deletes, and unreferenced media older than a day", async () => {
    const { userId } = await registerUser(harness);
    const old = new Date(Date.now() - 2 * 24 * 60 * 60_000);
    const fresh = new Date();
    const bytes = new Uint8Array([1, 2, 3]);
    const put = (key: string, createdAt: Date) =>
      harness.storage.buckets.public.set(key, { body: bytes, contentType: "image/webp", createdAt });

    const unknownId = crypto.randomUUID();
    put(`products/x/${unknownId}/thumb.webp`, old);
    const freshUnknown = crypto.randomUUID();
    put(`products/x/${freshUnknown}/thumb.webp`, fresh);

    const insertMedia = async (status: string, createdAt: Date) => {
      const id = crypto.randomUUID();
      await harness.sql`
        insert into media_objects (id, bucket, purpose, key_prefix, variants, width, height, uploaded_by, status, created_at)
        values (${id}, 'public', 'product', ${`products/x/${id}`}, '{}'::jsonb, 400, 400, ${userId}, ${status}, ${createdAt})`;
      put(`products/x/${id}/thumb.webp`, createdAt);
      return id;
    };
    const pending = await insertMedia("pending_delete", fresh);
    const orphan = await insertMedia("active", old);
    const recent = await insertMedia("active", fresh);

    await harness.queue.run("media.orphan-sweep");
    const remaining = harness.storage.keys("public").sort();
    expect(remaining).toEqual(
      [`products/x/${freshUnknown}/thumb.webp`, `products/x/${recent}/thumb.webp`].sort(),
    );
    const rows = await harness.sql<{ id: string }[]>`select id from media_objects`;
    expect(rows.map((row) => row.id)).toEqual([recent]);
    expect([pending, orphan]).not.toContain(recent);
  });
});
