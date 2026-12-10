import * as corpus from "../fixtures/media/corpus";
import { type DataBody, registerUser, type TestClient, type TestResponse } from "./client";
import type { Harness } from "./harness";

export type MasterIds = {
  categoryId: string;
  bottomsCategoryId: string;
  sizeId: string;
  bottomsSizeId: string;
  colorId: string;
  otherColorId: string;
  styleIds: string[];
  brandId: string;
  otherBrandId: string;
};

export async function masterIds(harness: Harness): Promise<MasterIds> {
  const [kaos] = await harness.sql<{ id: string }[]>`select id from categories where slug = 'kaos'`;
  const [jeans] = await harness.sql<{ id: string }[]>`select id from categories where slug = 'jeans'`;
  const [size] = await harness.sql<
    { id: string }[]
  >`select id from sizes where size_group = 'clothing' and slug = 'm'`;
  const [bottomsSize] = await harness.sql<
    { id: string }[]
  >`select id from sizes where size_group = 'bottoms' and slug = '30'`;
  const colors = await harness.sql<{ id: string }[]>`select id from colors order by sort_order limit 2`;
  const styles = await harness.sql<{ id: string }[]>`select id from styles order by sort_order limit 3`;
  const [uniqlo] = await harness.sql<{ id: string }[]>`select id from brands where slug = 'uniqlo'`;
  const [zara] = await harness.sql<{ id: string }[]>`select id from brands where slug = 'zara'`;
  if (
    !kaos ||
    !jeans ||
    !size ||
    !bottomsSize ||
    !uniqlo ||
    !zara ||
    colors.length < 2 ||
    styles.length < 3
  ) {
    throw new Error("master data missing");
  }
  return {
    categoryId: kaos.id,
    bottomsCategoryId: jeans.id,
    sizeId: size.id,
    bottomsSizeId: bottomsSize.id,
    colorId: colors[0]?.id as string,
    otherColorId: colors[1]?.id as string,
    styleIds: styles.map((style) => style.id),
    brandId: uniqlo.id,
    otherBrandId: zara.id,
  };
}

let sellerCounter = 0;

export async function makeSeller(
  harness: Harness,
  options: { cityCode?: string; provinceCode?: string; username?: string } = {},
): Promise<{ client: TestClient; userId: string; username: string }> {
  const registered = await registerUser(harness);
  sellerCounter += 1;
  const username = options.username ?? `seller_${sellerCounter}_${Math.floor(Math.random() * 10_000)}`;
  const profile = await registered.client.patch("/api/v1/users/me", { username, phone: "081234567890" });
  if (profile.status !== 200) throw new Error(`profile update failed: ${JSON.stringify(profile.body)}`);
  const address = await registered.client.post("/api/v1/users/me/addresses", {
    label: "Rumah",
    recipient_name: "Penjual Uji",
    phone: "081234567890",
    province_code: options.provinceCode ?? "31",
    city_code: options.cityCode ?? "31.74",
    district: "Kebayoran Baru",
    postal_code: "12110",
    full_address: "Jl. Senopati No. 10, RT 01/RW 02",
  });
  if (address.status !== 201) throw new Error(`address failed: ${JSON.stringify(address.body)}`);
  return { client: registered.client, userId: registered.userId, username };
}

export type ListingDetail = {
  id: string;
  slug: string;
  status: string;
  title: string;
  price: number;
  images: Array<{ id: string; position: number; thumb: string; large: string }>;
  location: { city: string | null; province: string | null };
  seller_profile: { city: string | null };
  owner: { moderation_reason: string | null; style_ids: string[] } | null;
};

export function listingBody(ids: MasterIds, overrides: Record<string, unknown> = {}) {
  return {
    title: "Kaos Uniqlo Airism Hitam",
    description: "Kaos Uniqlo Airism ukuran M, jarang dipakai, tanpa noda.",
    category_id: ids.categoryId,
    brand_id: ids.brandId,
    gender: "men",
    style_ids: ids.styleIds.slice(0, 2),
    size_id: ids.sizeId,
    color_id: ids.colorId,
    condition: "very_good",
    price: 85_000,
    original_price: 199_000,
    shipping_cost: 15_000,
    ...overrides,
  };
}

export async function createDraft(
  client: TestClient,
  ids: MasterIds,
  overrides: Record<string, unknown> = {},
): Promise<ListingDetail> {
  const response = await client.post<DataBody<ListingDetail>>(
    "/api/v1/products",
    listingBody(ids, overrides),
  );
  if (response.status !== 201) throw new Error(`create failed: ${JSON.stringify(response.body)}`);
  return response.body.data;
}

export async function uploadImage(
  client: TestClient,
  productId: string,
  bytes?: Uint8Array,
  path = `/api/v1/products/${productId}/images`,
  method = "POST",
): Promise<TestResponse<DataBody<ListingDetail>>> {
  const form = new FormData();
  form.append(
    "file",
    new File([new Uint8Array(bytes ?? (await corpus.validJpeg()))], "foto.jpg", { type: "image/jpeg" }),
  );
  return client.request<DataBody<ListingDetail>>(method, path, { form });
}

export async function publishedListing(
  client: TestClient,
  ids: MasterIds,
  overrides: Record<string, unknown> = {},
): Promise<ListingDetail> {
  const draft = await createDraft(client, ids, overrides);
  const upload = await uploadImage(client, draft.id);
  if (upload.status !== 201) throw new Error(`upload failed: ${JSON.stringify(upload.body)}`);
  const published = await client.post<DataBody<ListingDetail>>(`/api/v1/products/${draft.id}/publish`);
  if (published.status !== 200) throw new Error(`publish failed: ${JSON.stringify(published.body)}`);
  return published.body.data;
}
