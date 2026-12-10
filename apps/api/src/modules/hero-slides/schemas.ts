import { z } from "@hono/zod-openapi";
import { HERO_SLIDE_LIMITS, isInternalPath } from "@preloved/shared";

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, { error: message })
    .transform((value) => (value === "" ? null : value))
    .nullable()
    .optional();

const heading = z
  .string()
  .trim()
  .min(1, { error: "Judul wajib diisi." })
  .max(HERO_SLIDE_LIMITS.headingMax, { error: `Judul maksimal ${HERO_SLIDE_LIMITS.headingMax} karakter.` });

const buttonHref = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : value))
  .nullable()
  .optional()
  .refine((value) => value == null || isInternalPath(value), {
    error: "Link harus path di situs ini, diawali /. Contoh: /search?q=batik",
  });

const sortOrder = z.number().int().min(0).max(10_000);

export const AdminHeroSlideSchema = z
  .object({
    id: z.uuid(),
    heading: z.string(),
    body: z.string().nullable(),
    button_label: z.string().nullable(),
    button_href: z.string().nullable(),
    is_active: z.boolean(),
    sort_order: z.number().int(),
    image_url: z.string().nullable(),
    created_at: z.string(),
    updated_at: z.string(),
  })
  .openapi("AdminHeroSlide");

export const HeroSlideSchema = z
  .object({
    id: z.uuid(),
    heading: z.string(),
    body: z.string().nullable(),
    button_label: z.string().nullable(),
    button_href: z.string().nullable(),
    image: z.object({ large: z.string(), medium: z.string() }),
  })
  .openapi("HeroSlide");

export const HeroSlideCreateBodySchema = z
  .object({
    heading,
    body: optionalText(HERO_SLIDE_LIMITS.bodyMax, `Teks maksimal ${HERO_SLIDE_LIMITS.bodyMax} karakter.`),
    button_label: optionalText(
      HERO_SLIDE_LIMITS.buttonLabelMax,
      `Label tombol maksimal ${HERO_SLIDE_LIMITS.buttonLabelMax} karakter.`,
    ),
    button_href: buttonHref,
    is_active: z.boolean().default(true),
    sort_order: sortOrder.default(0),
  })
  .openapi("HeroSlideCreateBody");

export const HeroSlidePatchBodySchema = z
  .object({
    heading: heading.optional(),
    body: optionalText(HERO_SLIDE_LIMITS.bodyMax, `Teks maksimal ${HERO_SLIDE_LIMITS.bodyMax} karakter.`),
    button_label: optionalText(
      HERO_SLIDE_LIMITS.buttonLabelMax,
      `Label tombol maksimal ${HERO_SLIDE_LIMITS.buttonLabelMax} karakter.`,
    ),
    button_href: buttonHref,
    is_active: z.boolean().optional(),
    sort_order: sortOrder.optional(),
  })
  .openapi("HeroSlidePatchBody");

export type AdminHeroSlide = z.infer<typeof AdminHeroSlideSchema>;
export type HeroSlide = z.infer<typeof HeroSlideSchema>;
export type HeroSlideCreateBody = z.infer<typeof HeroSlideCreateBodySchema>;
export type HeroSlidePatchBody = z.infer<typeof HeroSlidePatchBodySchema>;
