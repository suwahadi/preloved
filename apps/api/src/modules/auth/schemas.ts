import { z } from "@hono/zod-openapi";
import { emailSchema, NEXT_PATH_MAX_LENGTH, nameSchema, passwordSchema } from "@preloved/shared";

export const RegisterBodySchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
    name: nameSchema,
    accept_terms: z.boolean(),
    age_confirmed: z.boolean(),
    turnstile_token: z.string().max(2048).optional(),
    next: z.string().max(NEXT_PATH_MAX_LENGTH).optional(),
  })
  .openapi("RegisterBody");

export const ResendVerificationBodySchema = z
  .object({ next: z.string().max(NEXT_PATH_MAX_LENGTH).optional() })
  .openapi("ResendVerificationBody");

export const VerifyEmailResultSchema = z
  .object({ data: z.object({ ok: z.literal(true), next: z.string().nullable() }) })
  .openapi("VerifyEmailResult");

export const LoginBodySchema = z
  .object({
    email: z.string().trim().min(1).max(255),
    password: z.string().min(1).max(128),
    turnstile_token: z.string().max(2048).optional(),
  })
  .openapi("LoginBody");

export const TokenBodySchema = z.object({ token: z.string().min(10).max(200) }).openapi("TokenBody");

export const ForgotPasswordBodySchema = z
  .object({
    email: z.string().trim().min(1).max(255),
    turnstile_token: z.string().max(2048).optional(),
  })
  .openapi("ForgotPasswordBody");

export const ResetPasswordBodySchema = z
  .object({ token: z.string().min(10).max(200), password: passwordSchema })
  .openapi("ResetPasswordBody");

export const CsrfResponseSchema = z.object({ data: z.object({ csrf_token: z.string() }) });

export const GoogleStartQuerySchema = z.object({ next: z.string().max(300).optional() });

export const GoogleCallbackQuerySchema = z.object({
  code: z.string().max(2048).optional(),
  state: z.string().max(200).optional(),
  error: z.string().max(200).optional(),
});
