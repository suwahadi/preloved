import { z } from "@hono/zod-openapi";
import { phoneSchema, SITE_LIMITS } from "@preloved/shared";

const blankToNull = (value: string) => (value.trim() === "" ? null : value);

const supportWhatsapp = z.string().transform(blankToNull).pipe(phoneSchema.nullable()).nullable().optional();

const supportEmail = z
  .string()
  .transform(blankToNull)
  .pipe(
    z
      .email({ error: "Email support tidak valid." })
      .max(SITE_LIMITS.supportEmailMax, { error: "Email support terlalu panjang." })
      .nullable(),
  )
  .nullable()
  .optional();

const imageSchema = z.object({ large: z.string(), medium: z.string() });

export const SiteInfoSchema = z
  .object({
    support_whatsapp: z.string().nullable(),
    support_email: z.string().nullable(),
    welcome_image: imageSchema.nullable(),
  })
  .openapi("SiteInfo");

export const SiteContactPatchBodySchema = z
  .object({
    support_whatsapp: supportWhatsapp,
    support_email: supportEmail,
  })
  .strict()
  .openapi("SiteContactPatchBody");

export type SiteInfo = z.infer<typeof SiteInfoSchema>;
export type SiteContactPatchBody = z.infer<typeof SiteContactPatchBodySchema>;
