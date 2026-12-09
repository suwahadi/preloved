import { z } from "@hono/zod-openapi";
import { sizeGroups } from "@preloved/shared";

export type CategoryNode = {
  id: string;
  name: string;
  slug: string;
  size_group: (typeof sizeGroups)[number] | null;
  children: CategoryNode[];
};

export const CategoryNodeSchema: z.ZodType<CategoryNode> = z
  .lazy(() =>
    z.object({
      id: z.uuid(),
      name: z.string(),
      slug: z.string(),
      size_group: z.enum(sizeGroups).nullable(),
      children: z.array(CategoryNodeSchema),
    }),
  )
  .openapi("CategoryNode", { type: "object" });

export const BrandSchema = z.object({ id: z.uuid(), name: z.string(), slug: z.string() }).openapi("Brand");

export const BrandQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const StyleSchema = z.object({ id: z.uuid(), name: z.string(), slug: z.string() }).openapi("Style");

export const SizeSchema = z
  .object({ id: z.uuid(), size_group: z.enum(sizeGroups), label: z.string(), slug: z.string() })
  .openapi("Size");

export const SizeQuerySchema = z.object({ group: z.enum(sizeGroups).optional() });

export const ColorSchema = z
  .object({ id: z.uuid(), name: z.string(), slug: z.string(), hex: z.string() })
  .openapi("Color");

export const ProvinceSchema = z.object({ code: z.string(), name: z.string() }).openapi("Province");

export const CitySchema = z
  .object({
    code: z.string(),
    province_code: z.string(),
    name: z.string(),
    type: z.enum(["kabupaten", "kota"]),
    display_name: z.string(),
  })
  .openapi("City");

export const ProvinceParamSchema = z.object({ code: z.string().regex(/^\d{2}$/) });
