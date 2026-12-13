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

type SiteInfo = {
  support_whatsapp: string | null;
  support_email: string | null;
  welcome_image: { large: string; medium: string } | null;
};

async function adminClient(): Promise<Client> {
  const admin = await registerUser(harness, { name: "Admin Situs" });
  await makeAdmin(harness, admin.userId);
  return admin.client;
}

function imageForm(bytes: Buffer, name: string): FormData {
  const form = new FormData();
  form.append("file", new File([new Uint8Array(bytes)], name));
  return form;
}

describe("site info", () => {
  test("admin sets support contact and the public endpoint returns it", async () => {
    const guest = new TestClient(harness, "10.0.0.21");
    const empty = await guest.get<DataBody<SiteInfo>>("/api/v1/site");
    expect(empty.status).toBe(200);
    expect(empty.body.data).toEqual({ support_whatsapp: null, support_email: null, welcome_image: null });

    const admin = await adminClient();
    const invalid = await admin.request<ErrorBody>("PATCH", "/api/v1/admin/site/contact", {
      body: { support_whatsapp: "12ab", support_email: "bukan-email" },
    });
    expect(invalid.status).toBe(422);

    const saved = await admin.request<DataBody<SiteInfo>>("PATCH", "/api/v1/admin/site/contact", {
      body: { support_whatsapp: "0812-3456-7890", support_email: "bantuan@preloved.test" },
    });
    expect(saved.status).toBe(200);
    expect(saved.body.data.support_whatsapp).toBe("+6281234567890");

    const shown = await guest.get<DataBody<SiteInfo>>("/api/v1/site");
    expect(shown.body.data.support_email).toBe("bantuan@preloved.test");

    const cleared = await admin.request<DataBody<SiteInfo>>("PATCH", "/api/v1/admin/site/contact", {
      body: { support_email: "" },
    });
    expect(cleared.body.data).toMatchObject({ support_whatsapp: "+6281234567890", support_email: null });

    const audit = await harness.sql<Array<{ action: string }>>`
      select action from admin_audit_logs where target_type = 'site' order by created_at
    `;
    expect(audit.map((row) => row.action)).toEqual(["site.contact_update", "site.contact_update"]);
  });

  test("admin uploads and removes the welcome image", async () => {
    const admin = await adminClient();
    const path = "/api/v1/admin/site/welcome-image";
    const small = await admin.request<ErrorBody>("PUT", path, {
      form: imageForm(await corpus.validJpeg(600, 900), "kecil.jpg"),
    });
    expect(small.status).toBe(422);
    expect(small.body.error.code).toBe("WELCOME_IMAGE_TOO_SMALL");

    const uploaded = await admin.request<DataBody<SiteInfo>>("PUT", path, {
      form: imageForm(await corpus.validJpeg(900, 1600), "sambutan.jpg"),
    });
    expect(uploaded.status).toBe(200);
    expect(uploaded.body.data.welcome_image?.large).toContain("/site/welcome/");

    const guest = new TestClient(harness, "10.0.0.22");
    const shown = await guest.get<DataBody<SiteInfo>>("/api/v1/site");
    expect(shown.body.data.welcome_image).toEqual(uploaded.body.data.welcome_image);

    const removed = await admin.request<DataBody<SiteInfo>>("DELETE", path);
    expect(removed.status).toBe(200);
    expect(removed.body.data.welcome_image).toBeNull();
    const media = await harness.sql<Array<{ status: string }>>`
      select status from media_objects where key_prefix like 'site/welcome/%'
    `;
    expect(media.every((row) => row.status !== "active")).toBe(true);
  });

  test("members cannot change site info", async () => {
    const member = await registerUser(harness, { name: "Member Biasa" });
    const denied = await member.client.request<ErrorBody>("PATCH", "/api/v1/admin/site/contact", {
      body: { support_email: "x@preloved.test" },
    });
    expect(denied.status).toBe(403);
  });
});
