import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import * as corpus from "../fixtures/media/corpus";
import {
  type TestClient as Client,
  type DataBody,
  type ErrorBody,
  makeAdmin,
  registerUser,
  TestClient,
} from "../helpers/client";
import { getHarness, type Harness } from "../helpers/harness";

let harness: Harness;

beforeAll(async () => {
  harness = await getHarness();
});

beforeEach(async () => {
  await harness.reset();
});

type AdminSlide = {
  id: string;
  heading: string;
  body: string | null;
  button_label: string | null;
  button_href: string | null;
  is_active: boolean;
  sort_order: number;
  image_url: string | null;
};
type PublicSlide = {
  id: string;
  heading: string;
  button_href: string | null;
  image: { large: string; medium: string };
};

async function adminClient(): Promise<Client> {
  const admin = await registerUser(harness, { name: "Admin Uji" });
  await makeAdmin(harness, admin.userId);
  return admin.client;
}

function imageForm(bytes: Buffer, name: string): FormData {
  const form = new FormData();
  form.append("file", new File([new Uint8Array(bytes)], name));
  return form;
}

async function createSlide(admin: Client, body: Record<string, unknown>) {
  return admin.request<DataBody<AdminSlide>>("POST", "/api/v1/admin/hero-slides", { body: body });
}

describe("hero slides", () => {
  test("admin creates a slide, uploads a landscape image, and the public list shows it", async () => {
    const admin = await adminClient();
    const created = await createSlide(admin, {
      heading: "  Koleksi batik pilihan  ",
      body: "",
      button_label: "Lihat batik",
      button_href: "/search?q=batik",
    });
    expect(created.status).toBe(201);
    expect(created.body.data.heading).toBe("Koleksi batik pilihan");
    expect(created.body.data.body).toBeNull();
    expect(created.body.data.image_url).toBeNull();
    const id = created.body.data.id;

    const guest = new TestClient(harness, "10.0.0.9");
    const empty = await guest.get<DataBody<PublicSlide[]>>("/api/v1/hero-slides");
    expect(empty.status).toBe(200);
    expect(empty.body.data).toEqual([]);

    const imagePath = `/api/v1/admin/hero-slides/${id}/image`;
    const portrait = await admin.request<ErrorBody>("PUT", imagePath, {
      form: imageForm(await corpus.validJpeg(1300, 1600), "tegak.jpg"),
    });
    expect(portrait.status).toBe(422);
    expect(portrait.body.error.code).toBe("HERO_IMAGE_TOO_SMALL");
    const narrow = await admin.request<ErrorBody>("PUT", imagePath, {
      form: imageForm(await corpus.validJpeg(1000, 500), "kecil.jpg"),
    });
    expect(narrow.status).toBe(422);
    expect(harness.storage.keys("public")).toHaveLength(0);

    const uploaded = await admin.request<DataBody<AdminSlide>>("PUT", imagePath, {
      form: imageForm(await corpus.validJpeg(1800, 800), "batik.jpg"),
    });
    expect(uploaded.status).toBe(200);
    expect(uploaded.body.data.image_url).toMatch(new RegExp(`/hero/${id}/.+/medium\\.webp$`));
    expect(harness.storage.keys("public")).toHaveLength(3);
    const [media] = await harness.sql<Array<{ purpose: string }>>`
      select mo.purpose from media_objects mo join hero_slides h on h.image_media_id = mo.id where h.id = ${id}
    `;
    expect(media?.purpose).toBe("hero");

    const listed = await guest.get<DataBody<PublicSlide[]>>("/api/v1/hero-slides");
    expect(listed.body.data).toHaveLength(1);
    expect(listed.body.data[0]?.button_href).toBe("/search?q=batik");
    expect(listed.body.data[0]?.image.large).toMatch(/\/large\.webp$/);
    expect(listed.body.data[0]?.image.medium).toMatch(/\/medium\.webp$/);
    expect(listed.headers.get("cache-control")).toContain("public");

    const hidden = await admin.request<DataBody<AdminSlide>>("PATCH", `/api/v1/admin/hero-slides/${id}`, {
      body: { is_active: false },
    });
    expect(hidden.status).toBe(200);
    expect((await guest.get<DataBody<PublicSlide[]>>("/api/v1/hero-slides")).body.data).toEqual([]);

    const removed = await admin.request("DELETE", `/api/v1/admin/hero-slides/${id}`);
    expect(removed.status).toBe(204);
    expect(harness.storage.keys("public")).toHaveLength(0);

    const actions = await harness.sql<Array<{ action: string }>>`
      select action from admin_audit_logs where target_id = ${id} order by created_at
    `;
    expect(actions.map((row) => row.action)).toEqual([
      "hero_slide.create",
      "hero_slide.update",
      "hero_slide.update",
      "hero_slide.delete",
    ]);
  });

  test("validates button links and pairs", async () => {
    const admin = await adminClient();
    for (const href of [
      "https://contoh.com",
      "//contoh.com",
      "javascript:alert(1)",
      "/\\contoh.com",
      "/a b",
    ]) {
      const response = await admin.request<ErrorBody>("POST", "/api/v1/admin/hero-slides", {
        body: { heading: "Promo", button_label: "Buka", button_href: href },
      });
      expect(response.status, href).toBe(422);
    }
    const labelOnly = await admin.request<ErrorBody>("POST", "/api/v1/admin/hero-slides", {
      body: { heading: "Promo", button_label: "Buka" },
    });
    expect(labelOnly.status).toBe(422);
    expect(labelOnly.body.error.details?.[0]?.field).toBe("button_href");

    const plain = await createSlide(admin, { heading: "Tanpa tombol" });
    expect(plain.status).toBe(201);
    const halfPatch = await admin.request<ErrorBody>(
      "PATCH",
      `/api/v1/admin/hero-slides/${plain.body.data.id}`,
      { body: { button_href: "/search" } },
    );
    expect(halfPatch.status).toBe(422);
    expect(halfPatch.body.error.details?.[0]?.field).toBe("button_label");
  });

  test("allows at most eight active slides", async () => {
    const admin = await adminClient();
    for (let index = 0; index < 8; index += 1) {
      expect((await createSlide(admin, { heading: `Slide ${index}`, sort_order: index })).status).toBe(201);
    }
    const ninth = await admin.request<ErrorBody>("POST", "/api/v1/admin/hero-slides", {
      body: { heading: "Slide 9" },
    });
    expect(ninth.status).toBe(409);
    expect(ninth.body.error.code).toBe("HERO_SLIDE_LIMIT");

    const draft = await createSlide(admin, { heading: "Cadangan", is_active: false });
    expect(draft.status).toBe(201);
    const activate = await admin.request<ErrorBody>(
      "PATCH",
      `/api/v1/admin/hero-slides/${draft.body.data.id}`,
      { body: { is_active: true } },
    );
    expect(activate.status).toBe(409);

    const list = await admin.get<DataBody<AdminSlide[]>>("/api/v1/admin/hero-slides");
    expect(list.body.data).toHaveLength(9);
    expect(list.body.data[0]?.heading).toBe("Slide 0");
  });

  test("only admins manage slides", async () => {
    const member = await registerUser(harness);
    const list = await member.client.get<ErrorBody>("/api/v1/admin/hero-slides");
    expect(list.status).toBe(403);
    const create = await member.client.request<ErrorBody>("POST", "/api/v1/admin/hero-slides", {
      body: { heading: "Promo" },
    });
    expect(create.status).toBe(403);
  });
});
