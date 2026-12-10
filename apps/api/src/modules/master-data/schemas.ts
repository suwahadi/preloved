import { z } from "@hono/zod-openapi";
import { sizeGroups } from "@preloved/shared";

const name = (max: number) => z.string().trim().min(1, { error: "Nama wajib diisi." }).max(max);
const slug = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { error: "Slug hanya huruf kecil, angka, dan tanda hubung." });
const sortOrder = z.number().int().min(0).max(10_000);
const reason = z.string().trim().max(1000).optional();

export const AdminCategorySchema = z
  .object({
    id: z.uuid(),
    parent_id: z.uuid().nullable(),
    name: z.string(),
    slug: z.string(),
    size_group: z.enum(sizeGroups).nullable(),
    is_active: z.boolean(),
    sort_order: z.number().int(),
    product_count: z.number().int(),
    image_url: z.string().nullable(),
    created_at: z.string(),
  })
  .openapi("AdminCategory");

export const CategoryCreateBodySchema = z
  .object({
    parent_id: z.uuid().nullable().optional(),
    name: name(80),
    slug: slug(100).optional(),
    size_group: z.enum(sizeGroups).nullable().optional(),
    is_active: z.boolean().default(true),
    sort_order: sortOrder.default(0),
    reason,
  })
  .openapi("CategoryCreateBody");

export const CategoryPatchBodySchema = z
  .object({
    name: name(80).optional(),
    slug: slug(100).optional(),
    size_group: z.enum(sizeGroups).nullable().optional(),
    is_active: z.boolean().optional(),
    sort_order: sortOrder.optional(),
    reason,
  })
  .openapi("CategoryPatchBody");

export const AdminStyleSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    slug: z.string(),
    is_active: z.boolean(),
    sort_order: z.number().int(),
    product_count: z.number().int(),
  })
  .openapi("AdminStyle");

export const StyleCreateBodySchema = z
  .object({
    name: name(60),
    slug: slug(80).optional(),
    is_active: z.boolean().default(true),
    sort_order: sortOrder.default(0),
    reason,
  })
  .openapi("StyleCreateBody");

export const StylePatchBodySchema = z
  .object({
    name: name(60).optional(),
    slug: slug(80).optional(),
    is_active: z.boolean().optional(),
    sort_order: sortOrder.optional(),
    reason,
  })
  .openapi("StylePatchBody");

export const AdminSizeSchema = z
  .object({
    id: z.uuid(),
    size_group: z.enum(sizeGroups),
    label: z.string(),
    slug: z.string(),
    sort_order: z.number().int(),
    product_count: z.number().int(),
  })
  .openapi("AdminSize");

export const SizeCreateBodySchema = z
  .object({
    size_group: z.enum(sizeGroups),
    label: name(30),
    slug: slug(40).optional(),
    sort_order: sortOrder.default(0),
    reason,
  })
  .openapi("SizeCreateBody");

export const SizePatchBodySchema = z
  .object({
    label: name(30).optional(),
    slug: slug(40).optional(),
    sort_order: sortOrder.optional(),
    reason,
  })
  .openapi("SizePatchBody");

const hex = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, { error: "Kode warna harus format #RRGGBB." })
  .transform((value) => value.toUpperCase());

export const AdminColorSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    slug: z.string(),
    hex: z.string(),
    sort_order: z.number().int(),
    product_count: z.number().int(),
  })
  .openapi("AdminColor");

export const ColorCreateBodySchema = z
  .object({ name: name(40), slug: slug(60).optional(), hex, sort_order: sortOrder.default(0), reason })
  .openapi("ColorCreateBody");

export const ColorPatchBodySchema = z
  .object({
    name: name(40).optional(),
    slug: slug(60).optional(),
    hex: hex.optional(),
    sort_order: sortOrder.optional(),
    reason,
  })
  .openapi("ColorPatchBody");

export const DeleteQuerySchema = z.object({ reason: z.string().trim().max(1000).optional() });

export type AdminCategory = z.infer<typeof AdminCategorySchema>;
export type CategoryCreateBody = z.infer<typeof CategoryCreateBodySchema>;
export type CategoryPatchBody = z.infer<typeof CategoryPatchBodySchema>;
export type AdminStyle = z.infer<typeof AdminStyleSchema>;
export type StyleCreateBody = z.infer<typeof StyleCreateBodySchema>;
export type StylePatchBody = z.infer<typeof StylePatchBodySchema>;
export type AdminSize = z.infer<typeof AdminSizeSchema>;
export type SizeCreateBody = z.infer<typeof SizeCreateBodySchema>;
export type SizePatchBody = z.infer<typeof SizePatchBodySchema>;
export type AdminColor = z.infer<typeof AdminColorSchema>;
export type ColorCreateBody = z.infer<typeof ColorCreateBodySchema>;
export type ColorPatchBody = z.infer<typeof ColorPatchBodySchema>;
