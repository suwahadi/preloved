import { z } from "@hono/zod-openapi";
import { ACCOUNT_NUMBER_PATTERN, normalizeAccountNumber, payoutChannelCodes } from "@preloved/shared";

const accountNumber = z
  .string()
  .trim()
  .transform(normalizeAccountNumber)
  .pipe(z.string().regex(ACCOUNT_NUMBER_PATTERN, { error: "Nomor rekening harus 6–20 digit angka." }));

const holderName = z
  .string()
  .trim()
  .min(2, { error: "Nama pemilik minimal 2 karakter." })
  .max(120, { error: "Nama pemilik maksimal 120 karakter." });

const bankCode = z.enum(payoutChannelCodes as [string, ...string[]], { error: "Bank tidak dikenal." });

export const BankAccountSchema = z
  .object({
    id: z.uuid(),
    bank_code: z.string(),
    bank_name: z.string(),
    account_holder_name: z.string(),
    account_number_last4: z.string(),
    is_default: z.boolean(),
    is_verified: z.boolean(),
    usable_after: z.string(),
    usable: z.boolean(),
    created_at: z.string(),
  })
  .openapi("BankAccount");

export const BankAccountBodySchema = z
  .object({
    bank_code: bankCode,
    account_number: accountNumber,
    account_holder_name: holderName,
    is_default: z.boolean().optional(),
  })
  .openapi("BankAccountBody");

export const BankAccountPatchBodySchema = z
  .object({
    bank_code: bankCode.optional(),
    account_number: accountNumber.optional(),
    account_holder_name: holderName.optional(),
    is_default: z.literal(true).optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    error: "Tidak ada perubahan.",
  })
  .openapi("BankAccountPatchBody");

export type BankAccount = z.infer<typeof BankAccountSchema>;
export type BankAccountBody = z.infer<typeof BankAccountBodySchema>;
export type BankAccountPatchBody = z.infer<typeof BankAccountPatchBodySchema>;
