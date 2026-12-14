import { z } from "@hono/zod-openapi";
import { brandStatuses, productStatuses } from "@preloved/shared";
import { ProductThumbnailSchema } from "../products/schemas";

export const AdminProductQuerySchema = z.object({
  status: z.enum(productStatuses).optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const AdminProductSchema = z
  .object({
    id: z.uuid(),
    slug: z.string(),
    title: z.string(),
    status: z.enum(productStatuses),
    price: z.number().int(),
    thumbnail: ProductThumbnailSchema.nullable(),
    moderation_reason: z.string().nullable(),
    seller: z.object({ id: z.uuid(), username: z.string().nullable(), name: z.string() }),
    created_at: z.string(),
    updated_at: z.string(),
  })
  .openapi("AdminProduct");

export const ReasonBodySchema = z
  .object({ reason: z.string().trim().max(500).optional() })
  .openapi("ReasonBody");

export const RequiredReasonBodySchema = z
  .object({
    reason: z
      .string({ error: "Alasan wajib diisi." })
      .trim()
      .min(5, { error: "Alasan minimal 5 karakter." })
      .max(500, { error: "Alasan maksimal 500 karakter." }),
  })
  .openapi("RequiredReasonBody");

export const AdminBrandQuerySchema = z.object({
  status: z.enum(brandStatuses).optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const AdminBrandSchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    slug: z.string(),
    status: z.enum(brandStatuses),
    merged_into: z.object({ id: z.uuid(), name: z.string(), slug: z.string() }).nullable(),
    logo_url: z.string().nullable(),
    product_count: z.number().int(),
    created_at: z.string(),
  })
  .openapi("AdminBrand");

export const BrandMergeBodySchema = z
  .object({ target_id: z.uuid(), reason: z.string().trim().max(500).optional() })
  .openapi("BrandMergeBody");

export const KeywordSchema = z
  .object({ id: z.uuid(), keyword: z.string(), is_active: z.boolean(), created_at: z.string() })
  .openapi("BlockedKeyword");

export const KeywordBodySchema = z
  .object({
    keyword: z
      .string({ error: "Kata wajib diisi." })
      .trim()
      .min(2, { error: "Kata minimal 2 karakter." })
      .max(100, { error: "Kata maksimal 100 karakter." }),
  })
  .openapi("BlockedKeywordBody");

export const KeywordPatchBodySchema = z.object({ is_active: z.boolean() }).openapi("BlockedKeywordPatchBody");

export type AdminProduct = z.infer<typeof AdminProductSchema>;
export type AdminBrand = z.infer<typeof AdminBrandSchema>;
export type Keyword = z.infer<typeof KeywordSchema>;
