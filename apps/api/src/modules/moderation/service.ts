import type { BrandStatus, ProductStatus } from "@preloved/shared";
import { normalizeKeyword, toWibIso } from "@preloved/shared";
import { asc, eq } from "drizzle-orm";
import { db, type Transaction } from "../../db/client";
import { isUniqueViolation } from "../../db/errors";
import { blockedKeywords, brands, mediaObjects, products } from "../../db/schema";
import { conflict, fieldError, invalidTransition, notFound } from "../../lib/errors";
import { brandLogoKeyPrefix, brandLogoUrl } from "../../lib/media/urls";
import { offsetMeta } from "../../lib/openapi";
import { now } from "../../lib/time/clock";
import { writeAuditLog } from "../admin/audit";
import {
  deleteMediaAfterCommit,
  enforceUploadRate,
  markMediaForDeletion,
  storeImage,
  withStoredMedia,
} from "../media/service";
import { thumbnailFor } from "../products/cards";
import { expirePendingOffers, lockProduct } from "../products/repository";
import * as repository from "./repository";
import type { AdminBrand, AdminProduct, Keyword } from "./schemas";

export type AuditActor = { adminId: string; ipAddress: string; userAgent: string | null };

const TAKEDOWN_STATUSES = new Set<ProductStatus>(["draft", "pending_review", "active", "archived"]);

export async function listProducts(query: {
  status?: ProductStatus | undefined;
  q?: string | undefined;
  page: number;
  limit: number;
}): Promise<{ data: AdminProduct[]; meta: ReturnType<typeof offsetMeta> }> {
  const { rows, total } = await repository.listProducts({
    status: query.status,
    q: query.q,
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
  });
  return {
    data: rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      title: row.title,
      status: row.status,
      price: Number(row.price),
      thumbnail: thumbnailFor(row.key_prefix, row.width, row.height),
      moderation_reason: row.moderation_reason,
      seller: { id: row.seller_id, username: row.seller_username, name: row.seller_name },
      created_at: toWibIso(row.created_at),
      updated_at: toWibIso(row.updated_at),
    })),
    meta: offsetMeta(query.page, query.limit, total),
  };
}

export async function approveProduct(actor: AuditActor, productId: string, reason?: string): Promise<void> {
  await db.transaction(async (tx) => {
    const product = await lockProduct(productId, tx);
    if (!product) throw notFound("Produk tidak ditemukan.");
    if (product.status !== "pending_review") throw invalidTransition();
    const timestamp = now();
    await tx
      .update(products)
      .set({
        status: "active",
        moderationReason: null,
        publishedAt: product.publishedAt ?? timestamp,
        updatedAt: timestamp,
      })
      .where(eq(products.id, product.id));
    await writeAuditLog(
      {
        ...actor,
        action: "product.approve",
        targetType: "product",
        targetId: product.id,
        before: { status: product.status },
        after: { status: "active" },
        reason: reason ?? null,
      },
      tx,
    );
  });
}

export async function rejectProduct(actor: AuditActor, productId: string, reason: string): Promise<void> {
  await db.transaction(async (tx) => {
    const product = await lockProduct(productId, tx);
    if (!product) throw notFound("Produk tidak ditemukan.");
    if (!TAKEDOWN_STATUSES.has(product.status)) throw invalidTransition();
    await expirePendingOffers(product.id, tx);
    await tx
      .update(products)
      .set({ status: "rejected", moderationReason: reason, updatedAt: now() })
      .where(eq(products.id, product.id));
    await writeAuditLog(
      {
        ...actor,
        action: "product.reject",
        targetType: "product",
        targetId: product.id,
        before: { status: product.status },
        after: { status: "rejected" },
        reason,
      },
      tx,
    );
  });
}

function toAdminBrand(row: repository.AdminBrandRow): AdminBrand {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    status: row.status,
    merged_into:
      row.merged_into_id && row.merged_into_name && row.merged_into_slug
        ? { id: row.merged_into_id, name: row.merged_into_name, slug: row.merged_into_slug }
        : null,
    logo_url: brandLogoUrl(row.id, row.logo_media_id),
    product_count: row.product_count,
    created_at: toWibIso(row.created_at),
  };
}

export async function listBrands(query: {
  status?: BrandStatus | undefined;
  q?: string | undefined;
  page: number;
  limit: number;
}): Promise<{ data: AdminBrand[]; meta: ReturnType<typeof offsetMeta> }> {
  const { rows, total } = await repository.listBrands({
    status: query.status,
    q: query.q,
    limit: query.limit,
    offset: (query.page - 1) * query.limit,
  });
  return { data: rows.map(toAdminBrand), meta: offsetMeta(query.page, query.limit, total) };
}

async function adminBrand(id: string): Promise<AdminBrand> {
  const { rows } = await repository.listBrands({ id, limit: 1, offset: 0 });
  const [row] = rows;
  if (!row) throw notFound("Brand tidak ditemukan.");
  return toAdminBrand(row);
}

async function lockEditableBrand(tx: Transaction, id: string): Promise<typeof brands.$inferSelect> {
  const [brand] = await tx.select().from(brands).where(eq(brands.id, id)).for("update").limit(1);
  if (!brand) throw notFound("Brand tidak ditemukan.");
  if (brand.status === "merged") throw conflict("BRAND_MERGED");
  return brand;
}

export async function setBrandLogo(actor: AuditActor, id: string, bytes: Uint8Array): Promise<AdminBrand> {
  const [target] = await db.select().from(brands).where(eq(brands.id, id)).limit(1);
  if (!target) throw notFound("Brand tidak ditemukan.");
  if (target.status === "merged") throw conflict("BRAND_MERGED");
  enforceUploadRate(actor.adminId);
  const media = await storeImage({
    bytes,
    bucket: "public",
    purpose: "brand",
    uploadedBy: actor.adminId,
    keyPrefix: (mediaId) => brandLogoKeyPrefix(id, mediaId),
  });
  const previous = await withStoredMedia(media, () =>
    db.transaction(async (tx) => {
      const current = await lockEditableBrand(tx, id);
      await tx.insert(mediaObjects).values(media);
      await tx.update(brands).set({ logoMediaId: media.id }).where(eq(brands.id, id));
      if (current.logoMediaId) await markMediaForDeletion(tx, [current.logoMediaId]);
      await writeAuditLog(
        {
          ...actor,
          action: "brand.logo.update",
          targetType: "brand",
          targetId: id,
          before: { logo_media_id: current.logoMediaId },
          after: { logo_media_id: media.id },
          reason: null,
        },
        tx,
      );
      return current.logoMediaId;
    }),
  );
  if (previous) await deleteMediaAfterCommit([previous]);
  return adminBrand(id);
}

export async function removeBrandLogo(actor: AuditActor, id: string): Promise<AdminBrand> {
  const previous = await db.transaction(async (tx) => {
    const current = await lockEditableBrand(tx, id);
    if (!current.logoMediaId) return null;
    await tx.update(brands).set({ logoMediaId: null }).where(eq(brands.id, id));
    await markMediaForDeletion(tx, [current.logoMediaId]);
    await writeAuditLog(
      {
        ...actor,
        action: "brand.logo.remove",
        targetType: "brand",
        targetId: id,
        before: { logo_media_id: current.logoMediaId },
        after: { logo_media_id: null },
        reason: null,
      },
      tx,
    );
    return current.logoMediaId;
  });
  if (previous) await deleteMediaAfterCommit([previous]);
  return adminBrand(id);
}

export async function approveBrand(actor: AuditActor, brandId: string, reason?: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [brand] = await tx.select().from(brands).where(eq(brands.id, brandId)).for("update").limit(1);
    if (!brand) throw notFound("Brand tidak ditemukan.");
    if (brand.status !== "pending") throw invalidTransition();
    await tx.update(brands).set({ status: "active" }).where(eq(brands.id, brand.id));
    await writeAuditLog(
      {
        ...actor,
        action: "brand.approve",
        targetType: "brand",
        targetId: brand.id,
        before: { status: brand.status },
        after: { status: "active" },
        reason: reason ?? null,
      },
      tx,
    );
  });
}

export async function mergeBrand(
  actor: AuditActor,
  brandId: string,
  targetId: string,
  reason?: string,
): Promise<number> {
  if (brandId === targetId) throw fieldError("target_id", "Brand tujuan harus berbeda.");
  const { moved, previousLogo } = await db.transaction(async (tx) => {
    const [source] = await tx.select().from(brands).where(eq(brands.id, brandId)).for("update").limit(1);
    const [target] = await tx.select().from(brands).where(eq(brands.id, targetId)).for("update").limit(1);
    if (!source) throw notFound("Brand tidak ditemukan.");
    if (target?.status !== "active") throw fieldError("target_id", "Brand tujuan harus aktif.");
    if (source.status === "merged") throw invalidTransition();
    const moved = await tx
      .update(products)
      .set({ brandId: target.id, updatedAt: now() })
      .where(eq(products.brandId, source.id))
      .returning({ id: products.id });
    await tx.update(brands).set({ mergedIntoId: target.id }).where(eq(brands.mergedIntoId, source.id));
    await tx
      .update(brands)
      .set({ status: "merged", mergedIntoId: target.id, logoMediaId: null })
      .where(eq(brands.id, source.id));
    if (source.logoMediaId) await markMediaForDeletion(tx, [source.logoMediaId]);
    await repository.upsertRedirect(`/brands/${source.slug}`, `/brands/${target.slug}`, tx);
    await writeAuditLog(
      {
        ...actor,
        action: "brand.merge",
        targetType: "brand",
        targetId: source.id,
        before: { status: source.status },
        after: { status: "merged", merged_into_id: target.id, products_moved: moved.length },
        reason: reason ?? null,
      },
      tx,
    );
    return { moved: moved.length, previousLogo: source.logoMediaId };
  });
  if (previousLogo) await deleteMediaAfterCommit([previousLogo]);
  return moved;
}

function toKeyword(row: typeof blockedKeywords.$inferSelect): Keyword {
  return { id: row.id, keyword: row.keyword, is_active: row.isActive, created_at: toWibIso(row.createdAt) };
}

export async function listKeywords(): Promise<Keyword[]> {
  const rows = await db.select().from(blockedKeywords).orderBy(asc(blockedKeywords.keyword));
  return rows.map(toKeyword);
}

export async function createKeyword(actor: AuditActor, keyword: string): Promise<Keyword> {
  const normalized = normalizeKeyword(keyword);
  if (normalized.length < 2) throw fieldError("keyword", "Kata tidak valid.");
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(blockedKeywords)
        .values({ keyword: normalized, createdBy: actor.adminId })
        .returning();
      if (!row) throw new Error("keyword insert failed");
      await writeAuditLog(
        {
          ...actor,
          action: "keyword.create",
          targetType: "blocked_keyword",
          targetId: row.id,
          after: { keyword: normalized },
        },
        tx,
      );
      return toKeyword(row);
    });
  } catch (error) {
    if (isUniqueViolation(error, "blocked_keywords_keyword_unique")) {
      throw conflict("VALIDATION_ERROR", "Kata sudah ada di daftar.");
    }
    throw error;
  }
}

export async function updateKeyword(actor: AuditActor, id: string, isActive: boolean): Promise<Keyword> {
  return db.transaction(async (tx) => {
    const [before] = await tx.select().from(blockedKeywords).where(eq(blockedKeywords.id, id)).limit(1);
    if (!before) throw notFound();
    const [row] = await tx
      .update(blockedKeywords)
      .set({ isActive })
      .where(eq(blockedKeywords.id, id))
      .returning();
    if (!row) throw notFound();
    await writeAuditLog(
      {
        ...actor,
        action: "keyword.update",
        targetType: "blocked_keyword",
        targetId: id,
        before: { is_active: before.isActive },
        after: { is_active: isActive },
      },
      tx,
    );
    return toKeyword(row);
  });
}

export async function deleteKeyword(actor: AuditActor, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [row] = await tx.delete(blockedKeywords).where(eq(blockedKeywords.id, id)).returning();
    if (!row) throw notFound();
    await writeAuditLog(
      {
        ...actor,
        action: "keyword.delete",
        targetType: "blocked_keyword",
        targetId: id,
        before: { keyword: row.keyword },
      },
      tx,
    );
  });
}
