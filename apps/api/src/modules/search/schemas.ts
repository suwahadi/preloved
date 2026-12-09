import { z } from "@hono/zod-openapi";
import { productConditions, productGenders, searchSorts, sitemapTypes } from "@preloved/shared";
import { csvList } from "../../lib/openapi";
import { ProductCardSchema } from "../products/schemas";

const enumList = <T extends readonly [string, ...string[]]>(values: T) =>
  csvList().pipe(z.array(z.enum(values)));

const priceParam = z.coerce
  .number({ error: "Harga harus angka." })
  .int({ error: "Harga harus bilangan bulat." })
  .min(0, { error: "Harga minimal 0." })
  .max(100_000_000, { error: "Harga maksimal Rp100.000.000." })
  .optional();

export const SearchQuerySchema = z
  .object({
    q: z
      .string()
      .optional()
      .transform((value) => {
        const normalized = value?.trim().replace(/\s+/g, " ");
        return normalized ? normalized : undefined;
      })
      .pipe(z.string().max(100, { error: "Kata kunci maksimal 100 karakter." }).optional()),
    category: z.string().max(100).optional(),
    brand: csvList(),
    gender: enumList(productGenders),
    style: csvList(),
    size: csvList(),
    color: csvList(),
    condition: enumList(productConditions),
    province: z
      .string()
      .regex(/^\d{2}$/, { error: "Kode provinsi tidak valid." })
      .optional(),
    city: z
      .string()
      .regex(/^\d{2}\.\d{2}$/, { error: "Kode kota tidak valid." })
      .optional(),
    min_price: priceParam,
    max_price: priceParam,
    seller: z.string().max(30).optional(),
    sort: z.enum(searchSorts).optional(),
    page: z.coerce
      .number()
      .int()
      .min(1)
      .max(50, { error: "Maksimal halaman 50. Perjelas filter pencarian." })
      .default(1),
    limit: z.coerce.number().int().min(1).max(100).default(30),
  })
  .refine(
    (value) =>
      value.min_price === undefined || value.max_price === undefined || value.min_price <= value.max_price,
    { error: "Harga minimum tidak boleh lebih besar dari harga maksimum.", path: ["min_price"] },
  );

export type SearchQuery = z.infer<typeof SearchQuerySchema>;
export type SearchFilters = Omit<SearchQuery, "sort" | "page" | "limit">;

export const SearchResponseSchema = z
  .object({
    data: z.array(ProductCardSchema),
    meta: z.object({
      query: z.string().nullable(),
      sort: z.enum(searchSorts),
      page: z.number().int(),
      limit: z.number().int(),
      total: z.number().int(),
      total_pages: z.number().int(),
    }),
  })
  .openapi("SearchResponse");

const FacetOptionSchema = z.object({ value: z.string(), label: z.string(), count: z.number().int() });

export const FiltersResponseSchema = z
  .object({
    data: z.object({
      categories: z.array(FacetOptionSchema.extend({ parent: z.string().nullable() })),
      brands: z.array(FacetOptionSchema),
      genders: z.array(FacetOptionSchema),
      styles: z.array(FacetOptionSchema),
      sizes: z.array(FacetOptionSchema),
      colors: z.array(FacetOptionSchema.extend({ hex: z.string() })),
      conditions: z.array(FacetOptionSchema),
      provinces: z.array(FacetOptionSchema),
      price: z.object({ min: z.number().int().nullable(), max: z.number().int().nullable() }),
    }),
  })
  .openapi("FiltersResponse");

export const SitemapParamsSchema = z.object({ type: z.enum(sitemapTypes) });
export const SitemapQuerySchema = z.object({ page: z.coerce.number().int().min(1).default(1) });

export const SitemapResponseSchema = z
  .object({
    data: z.array(z.object({ path: z.string(), updated_at: z.string() })),
    meta: z.object({
      page: z.number().int(),
      limit: z.number().int(),
      total: z.number().int(),
      total_pages: z.number().int(),
    }),
  })
  .openapi("SitemapResponse");
