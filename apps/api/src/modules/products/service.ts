import {
  findBlockedKeywords,
  formatCityName,
  productSlug,
  publicProductStatuses,
  randomBase36,
  toWibIso,
  toWibIsoOrNull,
} from "@preloved/shared";
import { and, count, desc, eq, sql } from "drizzle-orm";
import { getEnv } from "../../config/env";
import { type DbExecutor, db, type Transaction } from "../../db/client";
import { isUniqueViolation } from "../../db/errors";
import { conversations, mediaObjects, productImages, products } from "../../db/schema";
import {
  AppError,
  conflict,
  fieldError,
  invalidTransition,
  notFound,
  validationError,
} from "../../lib/errors";
import { avatarUrl, publicMediaUrl } from "../../lib/media/urls";
import { offsetMeta } from "../../lib/openapi";
import { hitRateLimit, MINUTE } from "../../lib/rate-limit";
import { now } from "../../lib/time/clock";
import type { SessionUser } from "../../types";
import { findDefaultOrigin } from "../addresses/repository";
import {
  deleteMediaAfterCommit,
  enforceUploadRate,
  markMediaForDeletion,
  storeImage,
  withStoredMedia,
} from "../media/service";
import { getSettings } from "../settings/service";
import { cardSelect, publicProductCondition, queryCards, sellerOnVacation, thumbnailFor } from "./cards";
import * as repository from "./repository";
import type { OwnerProduct, ProductBody, ProductCard, ProductDetail, ProductPatchBody } from "./schemas";

const LOCKED_STATUSES = new Set(["reserved", "sold"]);
const ARCHIVABLE_STATUSES = new Set(["draft", "active", "pending_review", "rejected"]);
const BOT_USER_AGENT =
  /bot|crawl|spider|slurp|facebookexternalhit|embedly|preview|headless|lighthouse|curl|wget/i;
const VIEWS_PER_MINUTE_PER_IP = 60;

type Detail = { field: string; message: string };

type ReferenceInput = {
  category_id: string;
  brand_id: string;
  size_id: string;
  color_id: string;
  style_ids?: string[] | undefined;
};

async function validateReferences(
  input: ReferenceInput,
  executor: DbExecutor,
  details: Detail[],
): Promise<void> {
  const [category, brand, size, color] = await Promise.all([
    repository.findCategory(input.category_id, executor),
    repository.findBrand(input.brand_id, executor),
    repository.findSize(input.size_id, executor),
    repository.findColor(input.color_id, executor),
  ]);
  if (!category?.isActive || !category.parentId || !category.sizeGroup) {
    details.push({ field: "category_id", message: "Pilih kategori paling spesifik yang aktif." });
  }
  if (!brand || brand.status === "merged") {
    details.push({ field: "brand_id", message: "Brand tidak valid." });
  }
  if (!size || (category?.sizeGroup && size.sizeGroup !== category.sizeGroup)) {
    details.push({ field: "size_id", message: "Ukuran tidak sesuai dengan kategori." });
  }
  if (!color) details.push({ field: "color_id", message: "Warna tidak valid." });
  if (input.style_ids) {
    const unique = [...new Set(input.style_ids)];
    const found = await repository.findActiveStyles(unique, executor);
    if (found.length !== unique.length || unique.length !== input.style_ids.length) {
      details.push({ field: "style_ids", message: "Style tidak valid." });
    }
  }
}

async function validatePricing(
  values: { price: number; original_price: number | null; min_offer_price: number | null },
  details: Detail[],
): Promise<void> {
  if (values.original_price !== null && values.original_price <= values.price) {
    details.push({ field: "original_price", message: "Harga asli harus lebih besar dari harga jual." });
  }
  if (values.min_offer_price !== null) {
    const settings = await getSettings();
    const floor = Math.ceil((values.price * settings.min_offer_percent) / 100);
    if (values.min_offer_price >= values.price) {
      details.push({ field: "min_offer_price", message: "Tawaran minimum harus lebih kecil dari harga." });
    } else if (values.min_offer_price < floor) {
      details.push({
        field: "min_offer_price",
        message: `Tawaran minimum tidak boleh di bawah ${settings.min_offer_percent}% dari harga.`,
      });
    }
  }
}

async function matchesBlocklist(texts: string[], executor: DbExecutor): Promise<string[]> {
  const keywords = await repository.activeBlockedKeywords(executor);
  if (keywords.length === 0) return [];
  return findBlockedKeywords(texts.join(" \n "), keywords);
}

function moderationReasonFor(matches: string[]): string {
  return `Mengandung kata yang perlu ditinjau: ${matches.join(", ")}`;
}

async function loadOwned(tx: Transaction, userId: string, productId: string) {
  const product = await repository.lockProduct(productId, tx);
  if (!product || product.sellerId !== userId) throw notFound("Produk tidak ditemukan.");
  return product;
}

function assertEditable(product: repository.ProductRow): void {
  if (LOCKED_STATUSES.has(product.status)) throw conflict("PRODUCT_NOT_EDITABLE");
}

export async function createProduct(user: SessionUser, body: ProductBody): Promise<ProductDetail> {
  const details: Detail[] = [];
  await validateReferences(body, db, details);
  await validatePricing(
    {
      price: body.price,
      original_price: body.original_price ?? null,
      min_offer_price: body.min_offer_price ?? null,
    },
    details,
  );
  if (details.length > 0) throw validationError(details);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const id = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(products)
          .values({
            sellerId: user.id,
            categoryId: body.category_id,
            brandId: body.brand_id,
            sizeId: body.size_id,
            colorId: body.color_id,
            gender: body.gender,
            title: body.title,
            slug: productSlug(body.title, randomBase36(4)),
            description: body.description,
            condition: body.condition,
            price: body.price,
            originalPrice: body.original_price ?? null,
            shippingCost: body.shipping_cost,
            weightGrams: body.weight_grams ?? null,
            isNegotiable: body.is_negotiable ?? true,
            minOfferPrice: body.min_offer_price ?? null,
            status: "draft",
          })
          .returning({ id: products.id });
        if (!row) throw new Error("product insert failed");
        await repository.replaceStyles(row.id, [...new Set(body.style_ids)], tx);
        return row.id;
      });
      return getProductForOwner(user, id);
    } catch (error) {
      if (isUniqueViolation(error, "products_slug_unique") && attempt < 4) continue;
      throw error;
    }
  }
  throw new Error("could not allocate product slug");
}

export async function updateProduct(
  user: SessionUser,
  productId: string,
  patch: ProductPatchBody,
): Promise<ProductDetail> {
  await db.transaction(async (tx) => {
    const product = await loadOwned(tx, user.id, productId);
    assertEditable(product);
    const merged = {
      category_id: patch.category_id ?? product.categoryId,
      brand_id: patch.brand_id ?? product.brandId,
      size_id: patch.size_id ?? product.sizeId,
      color_id: patch.color_id ?? product.colorId,
      price: patch.price ?? product.price,
      original_price: patch.original_price !== undefined ? patch.original_price : product.originalPrice,
      min_offer_price: patch.min_offer_price !== undefined ? patch.min_offer_price : product.minOfferPrice,
    };
    const details: Detail[] = [];
    const referencesChanged =
      patch.category_id !== undefined ||
      patch.brand_id !== undefined ||
      patch.size_id !== undefined ||
      patch.color_id !== undefined ||
      patch.style_ids !== undefined;
    if (referencesChanged) {
      await validateReferences({ ...merged, style_ids: patch.style_ids }, tx, details);
    }
    await validatePricing(merged, details);
    if (details.length > 0) throw validationError(details);

    const textChanged =
      (patch.title !== undefined && patch.title !== product.title) ||
      (patch.description !== undefined && patch.description !== product.description);
    let status = product.status;
    let moderationReason = product.moderationReason;
    if (product.status === "active" && textChanged) {
      const matches = await matchesBlocklist(
        [patch.title ?? product.title, patch.description ?? product.description],
        tx,
      );
      if (matches.length > 0) {
        status = "pending_review";
        moderationReason = moderationReasonFor(matches);
      }
    }
    if (patch.price !== undefined && patch.price !== product.price) {
      await repository.expirePendingOffers(product.id, tx);
    }
    await tx
      .update(products)
      .set({
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.description !== undefined ? { description: patch.description } : {}),
        categoryId: merged.category_id,
        brandId: merged.brand_id,
        sizeId: merged.size_id,
        colorId: merged.color_id,
        ...(patch.gender !== undefined ? { gender: patch.gender } : {}),
        ...(patch.condition !== undefined ? { condition: patch.condition } : {}),
        price: merged.price,
        originalPrice: merged.original_price,
        ...(patch.shipping_cost !== undefined ? { shippingCost: patch.shipping_cost } : {}),
        ...(patch.weight_grams !== undefined ? { weightGrams: patch.weight_grams } : {}),
        ...(patch.is_negotiable !== undefined ? { isNegotiable: patch.is_negotiable } : {}),
        minOfferPrice: merged.min_offer_price,
        status,
        moderationReason,
        updatedAt: now(),
      })
      .where(eq(products.id, product.id));
    if (patch.style_ids !== undefined) {
      await repository.replaceStyles(product.id, [...new Set(patch.style_ids)], tx);
    }
  });
  return getProductForOwner(user, productId);
}

export async function publishProduct(user: SessionUser, productId: string): Promise<ProductDetail> {
  await db.transaction(async (tx) => {
    const product = await loadOwned(tx, user.id, productId);
    if (product.status !== "draft") throw invalidTransition();
    const origin = await findDefaultOrigin(user.id, tx);
    if (!user.username || !user.phone || !origin) throw new AppError("SELLER_PROFILE_INCOMPLETE", 422);
    const details: Detail[] = [];
    await validateReferences(
      {
        category_id: product.categoryId,
        brand_id: product.brandId,
        size_id: product.sizeId,
        color_id: product.colorId,
      },
      tx,
      details,
    );
    if (details.length > 0) throw validationError(details);
    if ((await repository.countProductImages(product.id, tx)) === 0) {
      throw new AppError("PRODUCT_IMAGE_REQUIRED", 422);
    }
    const matches = await matchesBlocklist([product.title, product.description], tx);
    const timestamp = now();
    await tx
      .update(products)
      .set({
        status: matches.length > 0 ? "pending_review" : "active",
        moderationReason: matches.length > 0 ? moderationReasonFor(matches) : null,
        publishedAt: matches.length > 0 ? product.publishedAt : timestamp,
        provinceCode: origin.provinceCode,
        cityCode: origin.cityCode,
        updatedAt: timestamp,
      })
      .where(eq(products.id, product.id));
  });
  return getProductForOwner(user, productId);
}

export async function archiveProduct(user: SessionUser, productId: string): Promise<ProductDetail> {
  await db.transaction(async (tx) => {
    const product = await loadOwned(tx, user.id, productId);
    if (!ARCHIVABLE_STATUSES.has(product.status)) throw invalidTransition();
    await repository.expirePendingOffers(product.id, tx);
    await tx
      .update(products)
      .set({ status: "archived", updatedAt: now() })
      .where(eq(products.id, product.id));
  });
  return getProductForOwner(user, productId);
}

export async function unarchiveProduct(user: SessionUser, productId: string): Promise<ProductDetail> {
  await db.transaction(async (tx) => {
    const product = await loadOwned(tx, user.id, productId);
    if (product.status !== "archived") throw invalidTransition();
    await tx.update(products).set({ status: "draft", updatedAt: now() }).where(eq(products.id, product.id));
  });
  return getProductForOwner(user, productId);
}

export async function deleteProduct(user: SessionUser, productId: string): Promise<void> {
  const mediaIds = await db.transaction(async (tx) => {
    const product = await loadOwned(tx, user.id, productId);
    if (await repository.productHasOrders(product.id, tx)) throw conflict("PRODUCT_HAS_ORDERS");
    const [conversation] = await tx
      .select({ id: conversations.id })
      .from(conversations)
      .where(eq(conversations.productId, product.id))
      .limit(1);
    if (conversation || (await repository.productHasOffers(product.id, tx))) {
      throw conflict("PRODUCT_HAS_CONVERSATIONS");
    }
    const images = await repository.listProductImages(product.id, tx);
    const ids = images.map((image) => image.mediaId);
    await markMediaForDeletion(tx, ids);
    await tx.delete(products).where(eq(products.id, product.id));
    return ids;
  });
  await deleteMediaAfterCommit(mediaIds);
}

async function assertImageTarget(user: SessionUser, productId: string): Promise<repository.ProductRow> {
  const product = await repository.findProductById(productId);
  if (!product || product.sellerId !== user.id) throw notFound("Produk tidak ditemukan.");
  assertEditable(product);
  return product;
}

function productKeyPrefix(productId: string) {
  return (mediaId: string) => `products/${productId}/${mediaId}`;
}

export async function addImage(
  user: SessionUser,
  productId: string,
  bytes: Uint8Array,
): Promise<ProductDetail> {
  const product = await assertImageTarget(user, productId);
  const max = getEnv().PRODUCT_MAX_IMAGES;
  if ((await repository.countProductImages(product.id)) >= max)
    throw new AppError("PRODUCT_IMAGE_LIMIT", 422);
  enforceUploadRate(user.id);
  const media = await storeImage({
    bytes,
    bucket: "public",
    purpose: "product",
    uploadedBy: user.id,
    keyPrefix: productKeyPrefix(product.id),
  });
  await withStoredMedia(media, () =>
    db.transaction(async (tx) => {
      const locked = await loadOwned(tx, user.id, productId);
      assertEditable(locked);
      const images = await repository.listProductImages(locked.id, tx);
      if (images.length >= max) throw new AppError("PRODUCT_IMAGE_LIMIT", 422);
      await tx.insert(mediaObjects).values(media);
      await tx.insert(productImages).values({
        productId: locked.id,
        mediaId: media.id,
        position: images.length,
        altText: locked.title.slice(0, 180),
      });
      await tx.update(products).set({ updatedAt: now() }).where(eq(products.id, locked.id));
    }),
  );
  return getProductForOwner(user, productId);
}

export async function replaceImage(
  user: SessionUser,
  productId: string,
  imageId: string,
  bytes: Uint8Array,
): Promise<ProductDetail> {
  const product = await assertImageTarget(user, productId);
  enforceUploadRate(user.id);
  const media = await storeImage({
    bytes,
    bucket: "public",
    purpose: "product",
    uploadedBy: user.id,
    keyPrefix: productKeyPrefix(product.id),
  });
  const previous = await withStoredMedia(media, () =>
    db.transaction(async (tx) => {
      const locked = await loadOwned(tx, user.id, productId);
      assertEditable(locked);
      const [image] = await tx
        .select()
        .from(productImages)
        .where(and(eq(productImages.id, imageId), eq(productImages.productId, locked.id)))
        .limit(1);
      if (!image) throw notFound("Foto tidak ditemukan.");
      await tx.insert(mediaObjects).values(media);
      await tx.update(productImages).set({ mediaId: media.id }).where(eq(productImages.id, image.id));
      await markMediaForDeletion(tx, [image.mediaId]);
      await tx.update(products).set({ updatedAt: now() }).where(eq(products.id, locked.id));
      return image.mediaId;
    }),
  );
  await deleteMediaAfterCommit([previous]);
  return getProductForOwner(user, productId);
}

export async function reorderImages(
  user: SessionUser,
  productId: string,
  imageIds: string[],
): Promise<ProductDetail> {
  await db.transaction(async (tx) => {
    const product = await loadOwned(tx, user.id, productId);
    assertEditable(product);
    const images = await repository.listProductImages(product.id, tx);
    const current = new Set(images.map((image) => image.id));
    const requested = new Set(imageIds);
    if (
      requested.size !== imageIds.length ||
      requested.size !== current.size ||
      imageIds.some((id) => !current.has(id))
    ) {
      throw fieldError("image_ids", "Urutan foto harus berisi semua foto produk tepat satu kali.");
    }
    for (const [position, id] of imageIds.entries()) {
      await tx.update(productImages).set({ position }).where(eq(productImages.id, id));
    }
    await tx.update(products).set({ updatedAt: now() }).where(eq(products.id, product.id));
  });
  return getProductForOwner(user, productId);
}

export async function deleteImage(
  user: SessionUser,
  productId: string,
  imageId: string,
): Promise<ProductDetail> {
  const removed = await db.transaction(async (tx) => {
    const product = await loadOwned(tx, user.id, productId);
    assertEditable(product);
    const images = await repository.listProductImages(product.id, tx);
    const target = images.find((image) => image.id === imageId);
    if (!target) throw notFound("Foto tidak ditemukan.");
    if (images.length === 1 && (product.status === "active" || product.status === "pending_review")) {
      throw new AppError("PRODUCT_IMAGE_REQUIRED", 422);
    }
    await tx.delete(productImages).where(eq(productImages.id, target.id));
    const remaining = images.filter((image) => image.id !== target.id);
    for (const [position, image] of remaining.entries()) {
      if (image.position !== position) {
        await tx.update(productImages).set({ position }).where(eq(productImages.id, image.id));
      }
    }
    await markMediaForDeletion(tx, [target.mediaId]);
    await tx.update(products).set({ updatedAt: now() }).where(eq(products.id, product.id));
    return target.mediaId;
  });
  await deleteMediaAfterCommit([removed]);
  return getProductForOwner(user, productId);
}

function isPubliclyVisible(product: repository.ProductRow, sellerStatus: string | undefined): boolean {
  if (product.status === "sold") return Boolean(product.publishedAt);
  return (
    (publicProductStatuses as readonly string[]).includes(product.status) &&
    Boolean(product.publishedAt) &&
    sellerStatus === "active"
  );
}

async function buildDetail(
  product: repository.ProductRow,
  viewer: SessionUser | null,
): Promise<ProductDetail | null> {
  const [relations, images, productStyles, sellerSummary, location, settings] = await Promise.all([
    repository.loadProductRelations(product),
    repository.listProductImages(product.id),
    repository.listProductStyles(product.id),
    repository.loadSellerSummary(product.sellerId),
    repository.lookupCityAndProvince(product.cityCode),
    getSettings(),
  ]);
  const seller = sellerSummary.seller;
  if (!relations || !seller) return null;
  const isOwner = viewer?.id === product.sellerId;
  const visible = isPubliclyVisible(product, seller.status);
  if (!visible && !isOwner && viewer?.role !== "admin") return null;
  const soldCutoff = now().getTime() - settings.sold_product_index_days * 24 * 60 * 60_000;
  const indexable =
    visible &&
    (product.status !== "sold" || (product.soldAt !== null && product.soldAt.getTime() >= soldCutoff));
  const onVacation = sellerOnVacation(seller.vacationStartsAt, seller.vacationEndsAt);
  const favorited = viewer ? await repository.isFavorited(viewer.id, product.id) : false;
  const first = images[0];
  return {
    id: product.id,
    slug: product.slug,
    title: product.title,
    price: product.price,
    original_price: product.originalPrice,
    shipping_cost: product.shippingCost,
    currency: "IDR",
    status: product.status,
    condition: product.condition,
    size: { slug: relations.sizeSlug, label: relations.sizeLabel },
    brand: {
      name: relations.brandName,
      slug: relations.brandSlug,
      is_verified: relations.brandStatus === "active",
    },
    location: {
      city: location
        ? location.city_type === "kabupaten"
          ? `Kab. ${location.city_name}`
          : location.city_name
        : null,
      province: location?.province_name ?? null,
    },
    thumbnail: first ? thumbnailFor(first.keyPrefix, first.width, first.height) : null,
    seller: {
      username: seller.username,
      name: seller.name,
      on_vacation: onVacation,
      vacation_ends_at: onVacation ? toWibIsoOrNull(seller.vacationEndsAt) : null,
    },
    favorite_count: product.favoriteCount,
    is_favorited: favorited,
    published_at: toWibIsoOrNull(product.publishedAt),
    description: product.description,
    gender: product.gender,
    category: {
      name: relations.categoryName,
      slug: relations.categorySlug,
      parent:
        relations.parentName && relations.parentSlug
          ? { name: relations.parentName, slug: relations.parentSlug }
          : null,
    },
    color: { name: relations.colorName, slug: relations.colorSlug, hex: relations.colorHex },
    styles: productStyles.map((style) => ({ name: style.name, slug: style.slug })),
    weight_grams: product.weightGrams,
    is_negotiable: product.isNegotiable,
    images: images.map((image) => ({
      id: image.id,
      position: image.position,
      alt_text: image.altText,
      thumb: publicMediaUrl(image.keyPrefix, "thumb"),
      medium: publicMediaUrl(image.keyPrefix, "medium"),
      large: publicMediaUrl(image.keyPrefix, "large"),
      width: image.width,
      height: image.height,
    })),
    seller_profile: {
      id: seller.id,
      username: seller.username,
      name: seller.name,
      avatar_url: avatarUrl(seller.id, seller.avatarMediaId),
      on_vacation: onVacation,
      vacation_ends_at: onVacation ? toWibIsoOrNull(seller.vacationEndsAt) : null,
      follower_count: sellerSummary.followerCount,
      rating_average: sellerSummary.ratingAverage,
      rating_count: sellerSummary.ratingCount,
      city: sellerSummary.originCity ? formatCityName(sellerSummary.originCity) : null,
      joined_at: toWibIso(seller.createdAt),
    },
    view_count: product.viewCount,
    sold_at: toWibIsoOrNull(product.soldAt),
    created_at: toWibIso(product.createdAt),
    updated_at: toWibIso(product.updatedAt),
    is_owner: isOwner,
    indexable,
    owner: isOwner
      ? {
          category_id: product.categoryId,
          brand_id: product.brandId,
          brand_status: relations.brandStatus,
          size_id: product.sizeId,
          color_id: product.colorId,
          style_ids: productStyles.map((style) => style.id),
          min_offer_price: product.minOfferPrice,
          moderation_reason: product.moderationReason,
          has_orders: await repository.productHasOrders(product.id),
        }
      : null,
  };
}

export async function getProductBySlug(slug: string, viewer: SessionUser | null): Promise<ProductDetail> {
  const product = await repository.findProductBySlug(slug);
  if (!product) throw notFound("Produk tidak ditemukan.");
  const detail = await buildDetail(product, viewer);
  if (!detail) throw notFound("Produk tidak ditemukan.");
  return detail;
}

export async function getProductForOwner(user: SessionUser, productId: string): Promise<ProductDetail> {
  const product = await repository.findProductById(productId);
  if (!product || product.sellerId !== user.id) throw notFound("Produk tidak ditemukan.");
  const detail = await buildDetail(product, user);
  if (!detail) throw notFound("Produk tidak ditemukan.");
  return detail;
}

export async function relatedProducts(productId: string, viewer: SessionUser | null): Promise<ProductCard[]> {
  const product = await repository.findProductById(productId);
  if (!product) throw notFound("Produk tidak ditemukan.");
  return queryCards(sql`
    ${cardSelect(viewer?.id ?? null)}
    where ${publicProductCondition}
      and p.category_id = ${product.categoryId}
      and p.id <> ${product.id}
      and p.status = 'active'
    order by (p.brand_id = ${product.brandId}) desc, abs(p.price - ${product.price}) asc, p.published_at desc, p.id desc
    limit 12
  `);
}

export async function recordView(
  productId: string,
  viewer: SessionUser | null,
  userAgent: string | undefined,
  ip: string,
): Promise<boolean> {
  if (!userAgent || BOT_USER_AGENT.test(userAgent)) return false;
  if (!hitRateLimit("product-view", ip, VIEWS_PER_MINUTE_PER_IP, MINUTE).allowed) return false;
  const updated = await db
    .update(products)
    .set({
      viewCount: sql`${products.viewCount} + 1`,
      popularityScore: sql`${products.popularityScore} + 1`,
    })
    .where(
      and(
        eq(products.id, productId),
        sql`${products.status} in ('active', 'reserved')`,
        sql`${products.publishedAt} is not null`,
        viewer ? sql`${products.sellerId} <> ${viewer.id}` : sql`true`,
      ),
    )
    .returning({ id: products.id });
  return updated.length > 0;
}

export async function listMyProducts(
  userId: string,
  query: { status?: repository.ProductRow["status"] | undefined; page: number; limit: number },
): Promise<{ data: OwnerProduct[]; meta: ReturnType<typeof offsetMeta> }> {
  const where = and(
    eq(products.sellerId, userId),
    query.status ? eq(products.status, query.status) : undefined,
  );
  const [totalRow] = await db.select({ value: count() }).from(products).where(where);
  const rows = await db
    .select({
      product: products,
      imageCount: sql<number>`(select count(*)::int from product_images pi where pi.product_id = "products"."id")`,
      keyPrefix: sql<
        string | null
      >`(select m.key_prefix from product_images pi join media_objects m on m.id = pi.media_id where pi.product_id = "products"."id" order by pi.position limit 1)`,
      width: sql<
        number | null
      >`(select m.width from product_images pi join media_objects m on m.id = pi.media_id where pi.product_id = "products"."id" order by pi.position limit 1)`,
      height: sql<
        number | null
      >`(select m.height from product_images pi join media_objects m on m.id = pi.media_id where pi.product_id = "products"."id" order by pi.position limit 1)`,
    })
    .from(products)
    .where(where)
    .orderBy(desc(products.updatedAt), desc(products.id))
    .limit(query.limit)
    .offset((query.page - 1) * query.limit);
  return {
    data: rows.map((row) => ({
      id: row.product.id,
      slug: row.product.slug,
      title: row.product.title,
      status: row.product.status,
      price: row.product.price,
      thumbnail: thumbnailFor(row.keyPrefix, row.width, row.height),
      image_count: Number(row.imageCount),
      favorite_count: row.product.favoriteCount,
      view_count: row.product.viewCount,
      moderation_reason: row.product.moderationReason,
      published_at: toWibIsoOrNull(row.product.publishedAt),
      created_at: toWibIso(row.product.createdAt),
      updated_at: toWibIso(row.product.updatedAt),
    })),
    meta: offsetMeta(query.page, query.limit, totalRow?.value ?? 0),
  };
}
