import { z } from "@hono/zod-openapi";
import { emailSchema, nameSchema, passwordSchema, phoneSchema, usernameSchema } from "@preloved/shared";
import { MeUserSchema } from "./presenter";

export const ProfileSchema = MeUserSchema.extend({
  bio: z.string().nullable(),
  notification_preferences: z.object({ email_offers: z.boolean(), email_chat: z.boolean() }),
}).openapi("Profile");

export const UpdateProfileBodySchema = z
  .object({
    name: nameSchema.optional(),
    username: usernameSchema.nullable().optional(),
    phone: phoneSchema.nullable().optional(),
    bio: z.string().trim().max(500, { error: "Bio maksimal 500 karakter." }).nullable().optional(),
  })
  .openapi("UpdateProfileBody");

export const ChangePasswordBodySchema = z
  .object({
    current_password: z.string().max(128).optional(),
    new_password: passwordSchema,
  })
  .openapi("ChangePasswordBody");

export const EmailChangeBodySchema = z
  .object({
    new_email: emailSchema,
    password: z.string().max(128).optional(),
  })
  .openapi("EmailChangeBody");

export const SessionItemSchema = z
  .object({
    id: z.uuid(),
    user_agent: z.string().nullable(),
    ip_address: z.string().nullable(),
    current: z.boolean(),
    last_seen_at: z.string(),
    created_at: z.string(),
  })
  .openapi("SessionItem");

export const NotificationPreferencesBodySchema = z
  .object({
    email_offers: z.boolean().optional(),
    email_chat: z.boolean().optional(),
  })
  .openapi("NotificationPreferencesBody");

export const ConsentBodySchema = z
  .object({
    accept_terms: z.literal(true, { error: "Setujui S&K dan Kebijakan Privasi." }),
    age_confirmed: z.boolean().optional(),
  })
  .openapi("ConsentBody");

export const SessionIdParamSchema = z.object({ id: z.uuid() });

const isoDate = z.iso
  .datetime({ offset: true, error: "Format tanggal tidak valid." })
  .transform((value) => new Date(value));

export const VacationBodySchema = z
  .object({
    starts_at: isoDate.nullable(),
    ends_at: isoDate.nullable(),
  })
  .refine((value) => (value.starts_at === null) === (value.ends_at === null), {
    error: "Isi tanggal mulai dan selesai, atau kosongkan keduanya.",
    path: ["ends_at"],
  })
  .openapi("VacationBody");
