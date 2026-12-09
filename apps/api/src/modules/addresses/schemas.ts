import { z } from "@hono/zod-openapi";
import { phoneSchema, postalCodeSchema } from "@preloved/shared";

export const AddressSchema = z
  .object({
    id: z.uuid(),
    label: z.string(),
    recipient_name: z.string(),
    phone: z.string(),
    province: z.object({ code: z.string(), name: z.string() }),
    city: z.object({ code: z.string(), name: z.string(), display_name: z.string() }),
    district: z.string(),
    postal_code: z.string(),
    full_address: z.string(),
    is_default_shipping: z.boolean(),
    is_default_origin: z.boolean(),
    created_at: z.string(),
  })
  .openapi("Address");

const text = (label: string, min: number, max: number) =>
  z
    .string({ error: `${label} wajib diisi.` })
    .trim()
    .min(min, { error: min <= 1 ? `${label} wajib diisi.` : `${label} minimal ${min} karakter.` })
    .max(max, { error: `${label} maksimal ${max} karakter.` });

export const AddressBodySchema = z
  .object({
    label: text("Label", 1, 40),
    recipient_name: text("Nama penerima", 1, 120),
    phone: phoneSchema,
    province_code: z.string().regex(/^\d{2}$/, { error: "Provinsi tidak valid." }),
    city_code: z.string().regex(/^\d{2}\.\d{2}$/, { error: "Kota/kabupaten tidak valid." }),
    district: text("Kecamatan", 1, 100),
    postal_code: postalCodeSchema,
    full_address: text("Alamat lengkap", 10, 500),
    is_default_shipping: z.boolean().optional(),
    is_default_origin: z.boolean().optional(),
  })
  .openapi("AddressBody");

export const AddressPatchBodySchema = AddressBodySchema.partial().openapi("AddressPatchBody");

export type AddressBody = z.infer<typeof AddressBodySchema>;
export type AddressPatchBody = z.infer<typeof AddressPatchBodySchema>;
export type Address = z.infer<typeof AddressSchema>;
