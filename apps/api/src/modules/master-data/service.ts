import { slugify, toWibIso } from "@preloved/shared";
import { eq } from "drizzle-orm";
import { db, type Transaction } from "../../db/client";
import { isForeignKeyViolation, isUniqueViolation } from "../../db/errors";
import { categories, colors, mediaObjects, sizes, styles } from "../../db/schema";
import { conflict, fieldError, notFound } from "../../lib/errors";
import { jobs } from "../../lib/jobs/queue";
import { categoryImageKeyPrefix, categoryImageUrl } from "../../lib/media/urls";
import { writeAuditLog } from "../admin/audit";
import {
  deleteMediaAfterCommit,
  enforceUploadRate,
  markMediaForDeletion,
  storeImage,
  withStoredMedia,
} from "../media/service";
import { upsertRedirect } from "../moderation/repository";
import * as repository from "./repository";
import type {
  AdminCategory,
  AdminColor,
  AdminSize,
  AdminStyle,
  CategoryCreateBody,
  CategoryPatchBody,
  ColorCreateBody,
  ColorPatchBody,
  SizeCreateBody,
  SizePatchBody,
  StyleCreateBody,
  StylePatchBody,
} from "./schemas";

export type AdminActor = { adminId: string; ipAddress: string; userAgent: string | null };

const REINDEX_BATCH_SIZE = 500;

function slugFrom(explicit: string | undefined, source: string, max: number): string {
  const value = explicit ?? slugify(source, max);
  if (!value) throw fieldError("slug", "Slug tidak bisa dibuat dari nama ini.");
  return value;
}

async function guarded<T>(run: (tx: Transaction) => Promise<T>): Promise<T> {
  try {
    return await db.transaction(run);
  } catch (error) {
    if (isUniqueViolation(error)) throw conflict("SLUG_TAKEN");
    if (isForeignKeyViolation(error)) throw conflict("MASTER_DATA_IN_USE");
    throw error;
  }
}

function auditDiff<T extends Record<string, unknown>>(before: T, after: T) {
  const changedBefore: Record<string, unknown> = {};
  const changedAfter: Record<string, unknown> = {};
  for (const key of Object.keys(after)) {
    if (before[key] === after[key]) continue;
    changedBefore[key] = before[key];
    changedAfter[key] = after[key];
  }
  return { before: changedBefore, after: changedAfter };
}

type AuditTarget = { kind: repository.MasterDataKind; id: string; reason: string | null | undefined };

async function audit(
  tx: Transaction,
  actor: AdminActor,
  verb: "create" | "update" | "delete",
  target: AuditTarget,
  values: { before?: unknown; after?: unknown },
): Promise<void> {
  await writeAuditLog(
    {
      ...actor,
      action: `${target.kind}.${verb}`,
      targetType: target.kind,
      targetId: target.id,
      before: values.before ?? null,
      after: values.after ?? null,
      reason: target.reason ?? null,
    },
    tx,
  );
}

function presentCategory(row: repository.CategoryRow, productCount: number): AdminCategory {
  return {
    id: row.id,
    parent_id: row.parentId,
    name: row.name,
    slug: row.slug,
    size_group: row.sizeGroup,
    is_active: row.isActive,
    sort_order: row.sortOrder,
    product_count: productCount,
    image_url: categoryImageUrl(row.id, row.imageMediaId),
    created_at: toWibIso(row.createdAt),
  };
}

function assertSizeGroup(parentId: string | null, sizeGroup: string | null): void {
  if (parentId && !sizeGroup) throw fieldError("size_group", "Kategori turunan wajib punya grup ukuran.");
  if (!parentId && sizeGroup) throw fieldError("size_group", "Kategori utama tidak punya grup ukuran.");
}

export async function listCategories(): Promise<AdminCategory[]> {
  return (await repository.listCategories()).map((row) => presentCategory(row.category, row.productCount));
}

export async function createCategory(actor: AdminActor, body: CategoryCreateBody): Promise<AdminCategory> {
  const parentId = body.parent_id ?? null;
  const sizeGroup = body.size_group ?? null;
  assertSizeGroup(parentId, sizeGroup);
  const row = await guarded(async (tx) => {
    if (parentId) {
      const parent = await repository.lockCategory(tx, parentId);
      if (!parent) throw fieldError("parent_id", "Kategori induk tidak ditemukan.");
      if (parent.parentId !== null) throw fieldError("parent_id", "Kategori hanya 2 level.");
      if (await repository.categoryHasProducts(parent.id, tx)) {
        throw fieldError("parent_id", "Kategori induk sudah dipakai produk.");
      }
    }
    const [inserted] = await tx
      .insert(categories)
      .values({
        parentId,
        name: body.name,
        slug: slugFrom(body.slug, body.name, 100),
        sizeGroup,
        isActive: body.is_active,
        sortOrder: body.sort_order,
      })
      .returning();
    if (!inserted) throw new Error("category insert returned no row");
    await audit(
      tx,
      actor,
      "create",
      { kind: "category", id: inserted.id, reason: body.reason },
      { after: presentCategory(inserted, 0) },
    );
    return inserted;
  });
  return presentCategory(row, 0);
}

export async function updateCategory(
  actor: AdminActor,
  id: string,
  body: CategoryPatchBody,
): Promise<AdminCategory> {
  const { row, renamed } = await guarded(async (tx) => {
    const current = await repository.lockCategory(tx, id);
    if (!current) throw notFound();
    const sizeGroup = body.size_group === undefined ? current.sizeGroup : body.size_group;
    assertSizeGroup(current.parentId, sizeGroup);
    const [updated] = await tx
      .update(categories)
      .set({
        name: body.name ?? current.name,
        slug: body.slug ?? current.slug,
        sizeGroup,
        isActive: body.is_active ?? current.isActive,
        sortOrder: body.sort_order ?? current.sortOrder,
      })
      .where(eq(categories.id, id))
      .returning();
    if (!updated) throw notFound();
    if (updated.slug !== current.slug) {
      await upsertRedirect(`/categories/${current.slug}`, `/categories/${updated.slug}`, tx);
    }
    await audit(
      tx,
      actor,
      "update",
      { kind: "category", id, reason: body.reason },
      auditDiff(presentCategory(current, 0), presentCategory(updated, 0)),
    );
    return { row: updated, renamed: updated.name !== current.name };
  });
  if (renamed) await jobs().send("product.reindex-search", { category_id: id });
  return presentCategory(row, await repository.usageCount("category", id));
}

export async function deleteCategory(actor: AdminActor, id: string, reason: string | null): Promise<void> {
  const previous = await guarded(async (tx) => {
    const current = await repository.lockCategory(tx, id);
    if (!current) throw notFound();
    if (await repository.categoryHasChildren(id, tx)) throw conflict("MASTER_DATA_IN_USE");
    await tx.delete(categories).where(eq(categories.id, id));
    if (current.imageMediaId) await markMediaForDeletion(tx, [current.imageMediaId]);
    await audit(
      tx,
      actor,
      "delete",
      { kind: "category", id, reason },
      { before: presentCategory(current, 0) },
    );
    return current.imageMediaId;
  });
  if (previous) await deleteMediaAfterCommit([previous]);
}

async function lockRootCategory(tx: Transaction, id: string): Promise<repository.CategoryRow> {
  const current = await repository.lockCategory(tx, id);
  if (!current) throw notFound();
  if (current.parentId) throw conflict("CATEGORY_IMAGE_ROOT_ONLY");
  return current;
}

export async function setCategoryImage(
  actor: AdminActor,
  id: string,
  bytes: Uint8Array,
): Promise<AdminCategory> {
  const target = await repository.findCategory(id);
  if (!target) throw notFound();
  if (target.parentId) throw conflict("CATEGORY_IMAGE_ROOT_ONLY");
  enforceUploadRate(actor.adminId);
  const media = await storeImage({
    bytes,
    bucket: "public",
    purpose: "category",
    uploadedBy: actor.adminId,
    keyPrefix: (mediaId) => categoryImageKeyPrefix(id, mediaId),
  });
  const { row, previous } = await withStoredMedia(media, () =>
    db.transaction(async (tx) => {
      const current = await lockRootCategory(tx, id);
      await tx.insert(mediaObjects).values(media);
      const [updated] = await tx
        .update(categories)
        .set({ imageMediaId: media.id })
        .where(eq(categories.id, id))
        .returning();
      if (!updated) throw notFound();
      if (current.imageMediaId) await markMediaForDeletion(tx, [current.imageMediaId]);
      await audit(
        tx,
        actor,
        "update",
        { kind: "category", id, reason: null },
        auditDiff(presentCategory(current, 0), presentCategory(updated, 0)),
      );
      return { row: updated, previous: current.imageMediaId };
    }),
  );
  if (previous) await deleteMediaAfterCommit([previous]);
  return presentCategory(row, await repository.usageCount("category", id));
}

export async function removeCategoryImage(actor: AdminActor, id: string): Promise<AdminCategory> {
  const { row, previous } = await db.transaction(async (tx) => {
    const current = await lockRootCategory(tx, id);
    const [updated] = await tx
      .update(categories)
      .set({ imageMediaId: null })
      .where(eq(categories.id, id))
      .returning();
    if (!updated) throw notFound();
    if (current.imageMediaId) {
      await markMediaForDeletion(tx, [current.imageMediaId]);
      await audit(
        tx,
        actor,
        "update",
        { kind: "category", id, reason: null },
        auditDiff(presentCategory(current, 0), presentCategory(updated, 0)),
      );
    }
    return { row: updated, previous: current.imageMediaId };
  });
  if (previous) await deleteMediaAfterCommit([previous]);
  return presentCategory(row, await repository.usageCount("category", id));
}

export async function handleReindexSearchJob(data: Record<string, unknown>): Promise<void> {
  if (typeof data.category_id !== "string") return;
  await repository.touchCategoryProducts(data.category_id, REINDEX_BATCH_SIZE);
}

function presentStyle(row: repository.StyleRow, productCount: number): AdminStyle {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    is_active: row.isActive,
    sort_order: row.sortOrder,
    product_count: productCount,
  };
}

export async function listStyles(): Promise<AdminStyle[]> {
  return (await repository.listStyles()).map((row) => presentStyle(row.style, row.productCount));
}

export async function createStyle(actor: AdminActor, body: StyleCreateBody): Promise<AdminStyle> {
  const row = await guarded(async (tx) => {
    const [inserted] = await tx
      .insert(styles)
      .values({
        name: body.name,
        slug: slugFrom(body.slug, body.name, 80),
        isActive: body.is_active,
        sortOrder: body.sort_order,
      })
      .returning();
    if (!inserted) throw new Error("style insert returned no row");
    await audit(
      tx,
      actor,
      "create",
      { kind: "style", id: inserted.id, reason: body.reason },
      { after: presentStyle(inserted, 0) },
    );
    return inserted;
  });
  return presentStyle(row, 0);
}

export async function updateStyle(actor: AdminActor, id: string, body: StylePatchBody): Promise<AdminStyle> {
  const row = await guarded(async (tx) => {
    const current = await repository.lockStyle(tx, id);
    if (!current) throw notFound();
    const [updated] = await tx
      .update(styles)
      .set({
        name: body.name ?? current.name,
        slug: body.slug ?? current.slug,
        isActive: body.is_active ?? current.isActive,
        sortOrder: body.sort_order ?? current.sortOrder,
      })
      .where(eq(styles.id, id))
      .returning();
    if (!updated) throw notFound();
    await audit(
      tx,
      actor,
      "update",
      { kind: "style", id, reason: body.reason },
      auditDiff(presentStyle(current, 0), presentStyle(updated, 0)),
    );
    return updated;
  });
  return presentStyle(row, await repository.usageCount("style", id));
}

export async function deleteStyle(actor: AdminActor, id: string, reason: string | null): Promise<void> {
  await guarded(async (tx) => {
    const current = await repository.lockStyle(tx, id);
    if (!current) throw notFound();
    await tx.delete(styles).where(eq(styles.id, id));
    await audit(tx, actor, "delete", { kind: "style", id, reason }, { before: presentStyle(current, 0) });
  });
}

function presentSize(row: repository.SizeRow, productCount: number): AdminSize {
  return {
    id: row.id,
    size_group: row.sizeGroup,
    label: row.label,
    slug: row.slug,
    sort_order: row.sortOrder,
    product_count: productCount,
  };
}

export async function listSizes(): Promise<AdminSize[]> {
  return (await repository.listSizes()).map((row) => presentSize(row.size, row.productCount));
}

export async function createSize(actor: AdminActor, body: SizeCreateBody): Promise<AdminSize> {
  const row = await guarded(async (tx) => {
    const [inserted] = await tx
      .insert(sizes)
      .values({
        sizeGroup: body.size_group,
        label: body.label,
        slug: slugFrom(body.slug, body.label, 40),
        sortOrder: body.sort_order,
      })
      .returning();
    if (!inserted) throw new Error("size insert returned no row");
    await audit(
      tx,
      actor,
      "create",
      { kind: "size", id: inserted.id, reason: body.reason },
      { after: presentSize(inserted, 0) },
    );
    return inserted;
  });
  return presentSize(row, 0);
}

export async function updateSize(actor: AdminActor, id: string, body: SizePatchBody): Promise<AdminSize> {
  const row = await guarded(async (tx) => {
    const current = await repository.lockSize(tx, id);
    if (!current) throw notFound();
    const [updated] = await tx
      .update(sizes)
      .set({
        label: body.label ?? current.label,
        slug: body.slug ?? current.slug,
        sortOrder: body.sort_order ?? current.sortOrder,
      })
      .where(eq(sizes.id, id))
      .returning();
    if (!updated) throw notFound();
    await audit(
      tx,
      actor,
      "update",
      { kind: "size", id, reason: body.reason },
      auditDiff(presentSize(current, 0), presentSize(updated, 0)),
    );
    return updated;
  });
  return presentSize(row, await repository.usageCount("size", id));
}

export async function deleteSize(actor: AdminActor, id: string, reason: string | null): Promise<void> {
  await guarded(async (tx) => {
    const current = await repository.lockSize(tx, id);
    if (!current) throw notFound();
    await tx.delete(sizes).where(eq(sizes.id, id));
    await audit(tx, actor, "delete", { kind: "size", id, reason }, { before: presentSize(current, 0) });
  });
}

function presentColor(row: repository.ColorRow, productCount: number): AdminColor {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    hex: row.hex,
    sort_order: row.sortOrder,
    product_count: productCount,
  };
}

export async function listColors(): Promise<AdminColor[]> {
  return (await repository.listColors()).map((row) => presentColor(row.color, row.productCount));
}

export async function createColor(actor: AdminActor, body: ColorCreateBody): Promise<AdminColor> {
  const row = await guarded(async (tx) => {
    const [inserted] = await tx
      .insert(colors)
      .values({
        name: body.name,
        slug: slugFrom(body.slug, body.name, 60),
        hex: body.hex,
        sortOrder: body.sort_order,
      })
      .returning();
    if (!inserted) throw new Error("color insert returned no row");
    await audit(
      tx,
      actor,
      "create",
      { kind: "color", id: inserted.id, reason: body.reason },
      { after: presentColor(inserted, 0) },
    );
    return inserted;
  });
  return presentColor(row, 0);
}

export async function updateColor(actor: AdminActor, id: string, body: ColorPatchBody): Promise<AdminColor> {
  const row = await guarded(async (tx) => {
    const current = await repository.lockColor(tx, id);
    if (!current) throw notFound();
    const [updated] = await tx
      .update(colors)
      .set({
        name: body.name ?? current.name,
        slug: body.slug ?? current.slug,
        hex: body.hex ?? current.hex,
        sortOrder: body.sort_order ?? current.sortOrder,
      })
      .where(eq(colors.id, id))
      .returning();
    if (!updated) throw notFound();
    await audit(
      tx,
      actor,
      "update",
      { kind: "color", id, reason: body.reason },
      auditDiff(presentColor(current, 0), presentColor(updated, 0)),
    );
    return updated;
  });
  return presentColor(row, await repository.usageCount("color", id));
}

export async function deleteColor(actor: AdminActor, id: string, reason: string | null): Promise<void> {
  await guarded(async (tx) => {
    const current = await repository.lockColor(tx, id);
    if (!current) throw notFound();
    await tx.delete(colors).where(eq(colors.id, id));
    await audit(tx, actor, "delete", { kind: "color", id, reason }, { before: presentColor(current, 0) });
  });
}
