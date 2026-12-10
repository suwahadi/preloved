import { z } from "@hono/zod-openapi";
import { LISTING_LIMITS, productConditions, productGenders, productStatuses } from "@preloved/shared";

const money = z.number().int();

export const ProductThumbnailSchema = z
  .object({ thumb: z.string(), medium: z.string(), width: z.number().int(), height: z.number().int() })
  .openapi("ProductThumbnail");

export const ProductCardSchema = z
  .object({
    id: z.uuid(),
    slug: z.string(),
    title: z.string(),
    price: money,
    original_price: money.nullable(),
    shipping_cost: money,
    currency: z.literal("IDR"),
    status: z.enum(productStatuses),
    condition: z.enum(productConditions),
    size: z.object({ slug: z.string(), label: z.string() }),
    brand: z.object({ name: z.string(), slug: z.string(), is_verified: z.boolean() }),
    location: z.object({ city: z.string().nullable(), province: z.string().nullable() }),
    thumbnail: ProductThumbnailSchema.nullable(),
    seller: z.object({
      username: z.string().nullable(),
      name: z.string(),
      on_vacation: z.boolean(),
      vacation_ends_at: z.string().nullable(),
    }),
    favorite_count: z.number().int(),
    is_favorited: z.boolean(),
    published_at: z.string().nullable(),
  })
  .openapi("ProductCard");

export const ProductImageSchema = z
  .object({
    id: z.uuid(),
    position: z.number().int(),
    alt_text: z.string().nullable(),
    thumb: z.string(),
    medium: z.string(),
    large: z.string(),
    width: z.number().int(),
    height: z.number().int(),
  })
  .openapi("ProductImage");

export const ProductSellerSchema = z
  .object({
    id: z.uuid(),
    username: z.string().nullable(),
    name: z.string(),
    avatar_url: z.string().nullable(),
    on_vacation: z.boolean(),
    vacation_ends_at: z.string().nullable(),
    follower_count: z.number().int(),
    rating_average: z.number().nullable(),
    rating_count: z.number().int(),
    city: z.string().nullable(),
    joined_at: z.string(),
  })
  .openapi("ProductSeller");

export const ProductOwnerFieldsSchema = z
  .object({
    category_id: z.uuid(),
    brand_id: z.uuid(),
    brand_status: z.enum(["active", "pending", "merged"]),
    size_id: z.uuid(),
    color_id: z.uuid(),
    style_ids: z.array(z.uuid()),
    min_offer_price: money.nullable(),
    moderation_reason: z.string().nullable(),
    has_orders: z.boolean(),
  })
  .openapi("ProductOwnerFields");

export const ProductDetailSchema = ProductCardSchema.extend({
  description: z.string(),
  gender: z.enum(productGenders),
  category: z.object({
    name: z.string(),
    slug: z.string(),
    parent: z.object({ name: z.string(), slug: z.string() }).nullable(),
  }),
  color: z.object({ name: z.string(), slug: z.string(), hex: z.string() }),
  styles: z.array(z.object({ name: z.string(), slug: z.string() })),
  weight_grams: z.number().int().nullable(),
  is_negotiable: z.boolean(),
  images: z.array(ProductImageSchema),
  seller_profile: ProductSellerSchema,
  view_count: z.number().int(),
  sold_at: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
  is_owner: z.boolean(),
  indexable: z.boolean(),
  owner: ProductOwnerFieldsSchema.nullable(),
}).openapi("ProductDetail");

export const OwnerProductSchema = z
  .object({
    id: z.uuid(),
    slug: z.string(),
    title: z.string(),
    status: z.enum(productStatuses),
    price: money,
    thumbnail: ProductThumbnailSchema.nullable(),
    image_count: z.number().int(),
    favorite_count: z.number().int(),
    view_count: z.number().int(),
    moderation_reason: z.string().nullable(),
    published_at: z.string().nullable(),
    created_at: z.string(),
    updated_at: z.string(),
  })
  .openapi("OwnerProduct");

const titleSchema = z
  .string({ error: "Judul wajib diisi." })
  .trim()
  .min(LISTING_LIMITS.titleMin, { error: `Judul minimal ${LISTING_LIMITS.titleMin} karakter.` })
  .max(LISTING_LIMITS.titleMax, { error: `Judul maksimal ${LISTING_LIMITS.titleMax} karakter.` });

const descriptionSchema = z
  .string({ error: "Deskripsi wajib diisi." })
  .trim()
  .min(LISTING_LIMITS.descriptionMin, {
    error: `Deskripsi minimal ${LISTING_LIMITS.descriptionMin} karakter.`,
  })
  .max(LISTING_LIMITS.descriptionMax, {
    error: `Deskripsi maksimal ${LISTING_LIMITS.descriptionMax} karakter.`,
  });

const priceSchema = z
  .number({ error: "Harga wajib diisi." })
  .int({ error: "Harga harus bilangan bulat." })
  .min(LISTING_LIMITS.priceMin, { error: "Harga minimal Rp1.000." })
  .max(LISTING_LIMITS.priceMax, { error: "Harga maksimal Rp100.000.000." });

const optionalMoney = z.number().int({ error: "Nominal harus bilangan bulat." }).positive().nullable();

export const ProductBodySchema = z
  .object({
    title: titleSchema,
    description: descriptionSchema,
    category_id: z.uuid({ error: "Kategori wajib dipilih." }),
    brand_id: z.uuid({ error: "Brand wajib dipilih." }),
    gender: z.enum(productGenders, { error: "Gender wajib dipilih." }),
    style_ids: z
      .array(z.uuid())
      .min(LISTING_LIMITS.stylesMin, { error: "Pilih minimal 1 style." })
      .max(LISTING_LIMITS.stylesMax, { error: "Pilih maksimal 3 style." }),
    size_id: z.uuid({ error: "Ukuran wajib dipilih." }),
    color_id: z.uuid({ error: "Warna wajib dipilih." }),
    condition: z.enum(productConditions, { error: "Kondisi wajib dipilih." }),
    price: priceSchema,
    original_price: optionalMoney.optional(),
    shipping_cost: z
      .number({ error: "Ongkir wajib diisi." })
      .int()
      .min(LISTING_LIMITS.shippingMin, { error: "Ongkir tidak boleh negatif." })
      .max(LISTING_LIMITS.shippingMax, { error: "Ongkir maksimal Rp500.000." }),
    weight_grams: z
      .number()
      .int()
      .min(LISTING_LIMITS.weightMin, { error: "Berat minimal 1 gram." })
      .max(LISTING_LIMITS.weightMax, { error: "Berat maksimal 50.000 gram." })
      .nullable()
      .optional(),
    is_negotiable: z.boolean().optional(),
    min_offer_price: optionalMoney.optional(),
  })
  .openapi("ProductBody");

export const ProductPatchBodySchema = ProductBodySchema.partial().openapi("ProductPatchBody");

export const ImageOrderBodySchema = z
  .object({ image_ids: z.array(z.uuid()).min(1).max(20) })
  .openapi("ImageOrderBody");

export const ImageParamsSchema = z.object({ id: z.uuid(), imageId: z.uuid() });

export const SlugParamSchema = z.object({ slug: z.string().min(1).max(100) });

export const MyProductsQuerySchema = z.object({
  status: z.enum(productStatuses).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export type ProductCard = z.infer<typeof ProductCardSchema>;
export type ProductDetail = z.infer<typeof ProductDetailSchema>;
export type OwnerProduct = z.infer<typeof OwnerProductSchema>;
export type ProductBody = z.infer<typeof ProductBodySchema>;
export type ProductPatchBody = z.infer<typeof ProductPatchBodySchema>;
