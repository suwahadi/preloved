import { productConditions, productGenders, productSlug, randomBase36 } from "@preloved/shared";
import { and, eq, isNotNull, like, sql } from "drizzle-orm";
import { db } from "../db/client";
import {
  brands,
  categories,
  colors,
  productImages,
  productStyles,
  products,
  sizes,
  styles,
  userAddresses,
  users,
} from "../db/schema";
import { hashPassword } from "../modules/auth/password-policy";
import { getActiveConsentDocuments, recordConsents } from "../modules/legal/service";
import { runWalletReconciliation } from "../modules/wallet/reconcile";
import { seedDemoBrandLogos } from "./seed-brand-logos";
import { seedDemoCategoryImages } from "./seed-category-images";
import { type DemoSale, seedDemoOrders } from "./seed-demo-orders";
import {
  assertSeedAllowed,
  descriptionTemplates,
  majorCityCodes,
  seedPlaceholderMedia,
  titleAdjectives,
} from "./seed-support";

export const DEMO_DOMAIN = "demo.preloved.test";
export const DEMO_PASSWORD = "PrelovedDemo2026";
const DEMO_USERS = 20;
const DEMO_SELLERS = 15;
const DEMO_PRODUCTS = 200;
const DAY_MS = 24 * 60 * 60 * 1000;
const SOLD_MIN_AGE_DAYS = 6;

const firstNames = [
  "Ayu",
  "Budi",
  "Citra",
  "Dimas",
  "Eka",
  "Fajar",
  "Gita",
  "Hendra",
  "Intan",
  "Joko",
  "Kirana",
  "Lukman",
  "Maya",
  "Nanda",
  "Oki",
  "Putri",
  "Raka",
  "Sari",
  "Tegar",
  "Wulan",
];

function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(random: () => number, items: readonly T[]): T {
  const item = items[Math.floor(random() * items.length)];
  if (item === undefined) throw new Error("Data master kosong. Jalankan seed master dulu.");
  return item;
}

async function loadMasters() {
  const [leafCategories, brandRows, sizeRows, colorRows, styleRows] = await Promise.all([
    db
      .select({ id: categories.id, name: categories.name, sizeGroup: categories.sizeGroup })
      .from(categories)
      .where(and(isNotNull(categories.parentId), eq(categories.isActive, true))),
    db.select({ id: brands.id, name: brands.name }).from(brands).where(eq(brands.status, "active")),
    db.select({ id: sizes.id, sizeGroup: sizes.sizeGroup, label: sizes.label }).from(sizes),
    db.select({ id: colors.id, name: colors.name }).from(colors),
    db.select({ id: styles.id }).from(styles),
  ]);
  return { leafCategories, brandRows, sizeRows, colorRows, styleRows };
}

async function seedDemoUsers(): Promise<Array<{ id: string; cityCode: string; name: string }>> {
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const random = createRandom(7);
  const created: Array<{ id: string; cityCode: string; name: string }> = [];
  const consentDocumentIds = (await getActiveConsentDocuments()).map((document) => document.id);
  for (let index = 0; index < DEMO_USERS; index += 1) {
    const firstName = firstNames[index] ?? `Demo${index + 1}`;
    const isSeller = index < DEMO_SELLERS;
    const id = Bun.randomUUIDv7();
    const cityCode = pick(random, majorCityCodes);
    const phone = `0813${String(10_000_000 + index).padStart(8, "0")}`;
    await db.insert(users).values({
      id,
      email: `${firstName.toLowerCase()}@${DEMO_DOMAIN}`,
      emailVerifiedAt: new Date(),
      passwordHash,
      name: `${firstName} Demo`,
      username: `${firstName.toLowerCase()}_demo`,
      phone,
      bio: isSeller ? `Lemari preloved ${firstName}. Barang terawat, kirim cepat.` : null,
      ageConfirmedAt: new Date(),
    });
    await db.insert(userAddresses).values({
      id: Bun.randomUUIDv7(),
      userId: id,
      label: "Rumah",
      recipientName: `${firstName} Demo`,
      phone,
      provinceCode: cityCode.slice(0, 2),
      cityCode,
      district: "Kecamatan Demo",
      postalCode: "12345",
      fullAddress: `Jl. Demo No. ${index + 1}`,
      isDefaultShipping: true,
      isDefaultOrigin: true,
    });
    await recordConsents(id, consentDocumentIds, null);
    created.push({ id, cityCode, name: firstName });
  }
  return created;
}

export async function seedDemoData(): Promise<void> {
  assertSeedAllowed();
  const categoryImages = await seedDemoCategoryImages();
  if (categoryImages > 0) console.log(`Thumbnail kategori demo dibuat: ${categoryImages}.`);
  const brandLogos = await seedDemoBrandLogos();
  if (brandLogos > 0) console.log(`Logo brand demo dibuat: ${brandLogos}.`);
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(like(users.email, `%@${DEMO_DOMAIN}`))
    .limit(1);
  if (existing.length > 0) {
    console.log("Data demo sudah ada. Lewati seed demo.");
    return;
  }
  const masters = await loadMasters();
  const demoUsers = await seedDemoUsers();
  const sellers = demoUsers.slice(0, DEMO_SELLERS);
  const buyers = demoUsers.slice(DEMO_SELLERS);
  const sales: DemoSale[] = [];
  const random = createRandom(42);
  let imageIndex = 0;
  for (let index = 0; index < DEMO_PRODUCTS; index += 1) {
    const seller = pick(random, sellers);
    const category = pick(random, masters.leafCategories);
    const brand = pick(random, masters.brandRows);
    const color = pick(random, masters.colorRows);
    const groupSizes = masters.sizeRows.filter((size) => size.sizeGroup === category.sizeGroup);
    const size = pick(random, groupSizes);
    const title = `${brand.name} ${category.name} ${color.name} ${pick(random, titleAdjectives)}`;
    const price = Math.max(10_000, Math.round((25_000 + random() * 975_000) / 1000) * 1000);
    const roll = random();
    const status = roll < 0.85 ? "active" : roll < 0.92 ? "sold" : roll < 0.96 ? "draft" : "archived";
    const ageDays = Math.floor(random() * 60) + (status === "sold" ? SOLD_MIN_AGE_DAYS : 0);
    const publishedAt = status === "draft" ? null : new Date(Date.now() - ageDays * DAY_MS);
    const views = Math.floor(random() ** 2 * 500);
    const productId = Bun.randomUUIDv7();
    const slug = productSlug(title, randomBase36(6));
    const condition = pick(random, productConditions);
    const shippingCost = random() < 0.4 ? 0 : 15_000;
    const soldAt = status === "sold" && publishedAt ? new Date(publishedAt.getTime() + DAY_MS) : null;
    const sale: DemoSale | null = soldAt
      ? {
          productId,
          sellerId: seller.id,
          sellerCityCode: seller.cityCode,
          title,
          slug,
          condition,
          size: size.label,
          brand: brand.name,
          category: category.name,
          price,
          shippingCost,
          soldAt,
          mediaId: null,
        }
      : null;
    if (sale) sales.push(sale);
    await db.insert(products).values({
      id: productId,
      sellerId: seller.id,
      categoryId: category.id,
      brandId: brand.id,
      sizeId: size.id,
      colorId: color.id,
      gender: pick(random, productGenders),
      title,
      slug,
      description: `${pick(random, descriptionTemplates)} Ukuran ${category.name.toLowerCase()} sesuai foto.`,
      condition,
      price,
      originalPrice: random() < 0.3 ? price * 2 : null,
      shippingCost,
      weightGrams: 300 + Math.floor(random() * 1200),
      isNegotiable: random() < 0.8,
      provinceCode: seller.cityCode.slice(0, 2),
      cityCode: seller.cityCode,
      status,
      viewCount: views,
      popularityScore: views,
      publishedAt,
      soldAt,
    });
    const imageCount = 1 + Math.floor(random() * 2);
    for (let position = 0; position < imageCount; position += 1) {
      const mediaId = await seedPlaceholderMedia({
        index: imageIndex,
        uploadedBy: seller.id,
        keyPrefix: (id) => `products/${productId}/${id}`,
      });
      imageIndex += 1;
      if (sale && position === 0) sale.mediaId = mediaId;
      await db.insert(productImages).values({
        id: Bun.randomUUIDv7(),
        productId,
        mediaId,
        position,
        altText: title.slice(0, 180),
      });
    }
    const styleCount = 1 + Math.floor(random() * 2);
    for (let styleIndex = 0; styleIndex < styleCount; styleIndex += 1) {
      await db
        .insert(productStyles)
        .values({ productId, styleId: pick(random, masters.styleRows).id })
        .onConflictDoNothing();
    }
  }
  await db.execute(sql`analyze products`);
  const orderCount = await seedDemoOrders(sales, buyers);
  const run = await runWalletReconciliation();
  console.log(
    `Seed demo selesai: ${DEMO_USERS} user (password ${DEMO_PASSWORD}), ${DEMO_PRODUCTS} produk, ${imageIndex} foto, ${orderCount} pesanan. Rekonsiliasi: ${run.status}.`,
  );
}
