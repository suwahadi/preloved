import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import * as corpus from "../fixtures/media/corpus";
import { masterIds } from "../helpers/catalog";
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

type Category = { id: string; parent_id: string | null; image_url: string | null };
type CategoryNode = { id: string; image_url: string | null; children: CategoryNode[] };

async function adminClient(): Promise<Client> {
  const admin = await registerUser(harness, { name: "Admin Uji" });
  await makeAdmin(harness, admin.userId);
  return admin.client;
}

async function rootCategoryId(): Promise<string> {
  const [row] = await harness.sql<Array<{ id: string }>>`
    select id from categories where parent_id is null order by sort_order limit 1
  `;
  if (!row) throw new Error("root category missing");
  return row.id;
}

function imageForm(bytes: Buffer, name: string): FormData {
  const form = new FormData();
  form.append("file", new File([new Uint8Array(bytes)], name));
  return form;
}

describe("category thumbnail", () => {
  test("admin uploads, replaces, and removes a WebP thumbnail for a root category", async () => {
    const admin = await adminClient();
    const rootId = await rootCategoryId();
    const path = `/api/v1/admin/categories/${rootId}/image`;

    const first = await admin.request<DataBody<Category>>("PUT", path, {
      form: imageForm(await corpus.validJpeg(1200, 900), "pria.jpg"),
    });
    expect(first.status).toBe(200);
    expect(first.body.data.image_url).toMatch(new RegExp(`/categories/${rootId}/.+/medium\\.webp$`));
    const firstKeys = harness.storage.keys("public");
    expect(firstKeys).toHaveLength(3);
    for (const key of firstKeys) {
      expect(key.endsWith(".webp")).toBe(true);
      expect(harness.storage.buckets.public.get(key)?.contentType).toBe("image/webp");
    }
    const [media] = await harness.sql<Array<{ purpose: string }>>`
      select mo.purpose from media_objects mo join categories c on c.image_media_id = mo.id
      where c.id = ${rootId}
    `;
    expect(media?.purpose).toBe("category");

    const tree = await admin.get<DataBody<CategoryNode[]>>("/api/v1/categories");
    const node = tree.body.data.find((category) => category.id === rootId);
    expect(node?.image_url).toBe(first.body.data.image_url);
    expect(node?.children.every((child) => child.image_url === null)).toBe(true);

    const second = await admin.request<DataBody<Category>>("PUT", path, {
      form: imageForm(await corpus.validPng(600, 600), "pria.png"),
    });
    expect(second.status).toBe(200);
    expect(second.body.data.image_url).not.toBe(first.body.data.image_url);
    const secondKeys = harness.storage.keys("public");
    expect(secondKeys).toHaveLength(3);
    for (const key of firstKeys) expect(secondKeys).not.toContain(key);

    const removed = await admin.delete<DataBody<Category>>(path);
    expect(removed.status).toBe(200);
    expect(removed.body.data.image_url).toBeNull();
    expect(harness.storage.keys("public")).toHaveLength(0);

    const actions = await harness.sql<Array<{ action: string }>>`
      select action from admin_audit_logs where target_id = ${rootId} order by created_at
    `;
    expect(actions.map((row) => row.action)).toEqual([
      "category.update",
      "category.update",
      "category.update",
    ]);
  });

  test("rejects subcategories, non-image files, and non-admin users", async () => {
    const admin = await adminClient();
    const rootId = await rootCategoryId();
    const ids = await masterIds(harness);

    const child = await admin.request<ErrorBody>("PUT", `/api/v1/admin/categories/${ids.categoryId}/image`, {
      form: imageForm(await corpus.validJpeg(), "kaos.jpg"),
    });
    expect(child.status).toBe(409);
    expect(child.body.error.code).toBe("CATEGORY_IMAGE_ROOT_ONLY");

    const path = `/api/v1/admin/categories/${rootId}/image`;
    const svg = await admin.request<ErrorBody>("PUT", path, {
      form: imageForm(corpus.svgWithScript(), "x.svg"),
    });
    expect(svg.status).toBe(415);
    const html = await admin.request<ErrorBody>("PUT", path, {
      form: imageForm(corpus.htmlRenamed(), "x.jpg"),
    });
    expect(html.status).toBe(415);
    const gif = await admin.request<ErrorBody>("PUT", path, {
      form: imageForm(await corpus.gifImage(), "x.gif"),
    });
    expect(gif.status).toBe(415);
    const tiny = await admin.request<ErrorBody>("PUT", path, {
      form: imageForm(await corpus.tinyJpeg(), "x.jpg"),
    });
    expect(tiny.status).toBe(422);
    expect(harness.storage.keys("public")).toHaveLength(0);

    const member = await registerUser(harness);
    const forbidden = await member.client.request<ErrorBody>("PUT", path, {
      form: imageForm(await corpus.validJpeg(), "pria.jpg"),
    });
    expect(forbidden.status).toBe(403);
  });
});
