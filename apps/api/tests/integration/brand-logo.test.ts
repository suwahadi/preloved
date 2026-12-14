import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import * as corpus from "../fixtures/media/corpus";
import { makeSeller, masterIds, publishedListing } from "../helpers/catalog";
import {
  type TestClient as Client,
  type DataBody,
  type ErrorBody,
  makeAdmin,
  registerUser,
} from "../helpers/client";
import { getHarness, type Harness } from "../helpers/harness";

let harness: Harness;

beforeAll(async () => {
  harness = await getHarness();
});

beforeEach(async () => {
  await harness.reset();
});

type AdminBrand = { id: string; slug: string; status: string; logo_url: string | null };
type Brand = { id: string; name: string; slug: string; logo_url: string | null };

async function adminClient(): Promise<Client> {
  const admin = await registerUser(harness, { name: "Admin Uji" });
  await makeAdmin(harness, admin.userId);
  return admin.client;
}

async function brandId(slug: string): Promise<string> {
  const [row] = await harness.sql<Array<{ id: string }>>`select id from brands where slug = ${slug}`;
  if (!row) throw new Error(`brand ${slug} missing`);
  return row.id;
}

function imageForm(bytes: Buffer, name: string): FormData {
  const form = new FormData();
  form.append("file", new File([new Uint8Array(bytes)], name));
  return form;
}

describe("brand logo", () => {
  test("admin uploads, replaces, and removes a logo shown in public brand endpoints", async () => {
    const admin = await adminClient();
    const seller = await makeSeller(harness);
    const ids = await masterIds(harness);
    await publishedListing(seller.client, ids);
    const zaraId = await brandId("zara");
    const path = `/api/v1/admin/brands/${zaraId}/logo`;

    const first = await admin.request<DataBody<AdminBrand>>("PUT", path, {
      form: imageForm(await corpus.validPng(600, 600), "zara.png"),
    });
    expect(first.status).toBe(200);
    expect(first.body.data.logo_url).toMatch(new RegExp(`/brands/${zaraId}/.+/thumb\\.webp$`));
    const firstKeys = harness.storage.keys("public").filter((key) => key.startsWith("brands/"));
    expect(firstKeys).toHaveLength(3);
    const [media] = await harness.sql<Array<{ purpose: string }>>`
      select mo.purpose from media_objects mo join brands b on b.logo_media_id = mo.id where b.id = ${zaraId}
    `;
    expect(media?.purpose).toBe("brand");

    const list = await admin.get<DataBody<Brand[]>>("/api/v1/brands?q=zara");
    expect(list.body.data[0]?.logo_url).toBe(first.body.data.logo_url);
    const detail = await admin.get<DataBody<Brand>>("/api/v1/brands/zara");
    expect(detail.body.data.logo_url).toBe(first.body.data.logo_url);
    const uniqlo = await admin.get<DataBody<Brand>>("/api/v1/brands/uniqlo");
    expect(uniqlo.body.data.logo_url).toBeNull();
    const adminList = await admin.get<DataBody<AdminBrand[]>>("/api/v1/admin/brands?q=zara");
    expect(adminList.body.data[0]?.logo_url).toBe(first.body.data.logo_url);

    const second = await admin.request<DataBody<AdminBrand>>("PUT", path, {
      form: imageForm(await corpus.validJpeg(800, 400), "zara.jpg"),
    });
    expect(second.status).toBe(200);
    expect(second.body.data.logo_url).not.toBe(first.body.data.logo_url);
    const secondKeys = harness.storage.keys("public").filter((key) => key.startsWith("brands/"));
    expect(secondKeys).toHaveLength(3);
    for (const key of firstKeys) expect(secondKeys).not.toContain(key);

    const removed = await admin.delete<DataBody<AdminBrand>>(path);
    expect(removed.status).toBe(200);
    expect(removed.body.data.logo_url).toBeNull();
    expect(harness.storage.keys("public").filter((key) => key.startsWith("brands/"))).toHaveLength(0);
    const again = await admin.delete<DataBody<AdminBrand>>(path);
    expect(again.status).toBe(200);

    const actions = await harness.sql<Array<{ action: string }>>`
      select action from admin_audit_logs where target_id = ${zaraId} order by created_at
    `;
    expect(actions.map((row) => row.action)).toEqual([
      "brand.logo.update",
      "brand.logo.update",
      "brand.logo.remove",
    ]);
  });

  test("merge drops the source logo and merged brands reject new logos", async () => {
    const admin = await adminClient();
    const zaraId = await brandId("zara");
    const uniqloId = await brandId("uniqlo");
    const upload = await admin.request<DataBody<AdminBrand>>("PUT", `/api/v1/admin/brands/${zaraId}/logo`, {
      form: imageForm(await corpus.validPng(600, 600), "zara.png"),
    });
    expect(upload.status).toBe(200);

    const merged = await admin.post(`/api/v1/admin/brands/${zaraId}/merge`, { target_id: uniqloId });
    expect(merged.status).toBe(200);
    const [row] = await harness.sql<Array<{ logo_media_id: string | null }>>`
      select logo_media_id from brands where id = ${zaraId}
    `;
    expect(row?.logo_media_id).toBeNull();
    expect(harness.storage.keys("public").filter((key) => key.startsWith("brands/"))).toHaveLength(0);

    const rejected = await admin.request<ErrorBody>("PUT", `/api/v1/admin/brands/${zaraId}/logo`, {
      form: imageForm(await corpus.validPng(600, 600), "zara.png"),
    });
    expect(rejected.status).toBe(409);
    expect(rejected.body.error.code).toBe("BRAND_MERGED");
  });

  test("rejects non-image files, small images, unknown brands, and non-admin users", async () => {
    const admin = await adminClient();
    const path = `/api/v1/admin/brands/${await brandId("zara")}/logo`;
    const svg = await admin.request<ErrorBody>("PUT", path, {
      form: imageForm(corpus.svgWithScript(), "x.svg"),
    });
    expect(svg.status).toBe(415);
    const tiny = await admin.request<ErrorBody>("PUT", path, {
      form: imageForm(await corpus.tinyJpeg(), "x.jpg"),
    });
    expect(tiny.status).toBe(422);
    const missing = await admin.request<ErrorBody>("PUT", `/api/v1/admin/brands/${Bun.randomUUIDv7()}/logo`, {
      form: imageForm(await corpus.validPng(600, 600), "x.png"),
    });
    expect(missing.status).toBe(404);
    expect(harness.storage.keys("public")).toHaveLength(0);

    const member = await registerUser(harness);
    const forbidden = await member.client.request<ErrorBody>("PUT", path, {
      form: imageForm(await corpus.validPng(600, 600), "x.png"),
    });
    expect(forbidden.status).toBe(403);
  });
});
