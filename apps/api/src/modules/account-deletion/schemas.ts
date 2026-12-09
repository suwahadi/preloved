import { z } from "@hono/zod-openapi";

export const DELETE_CONFIRMATION = "HAPUS";

export const DeleteAccountBodySchema = z
  .object({
    password: z.string().max(200).optional(),
    confirmation: z.literal(DELETE_CONFIRMATION, { error: 'Ketik "HAPUS" untuk konfirmasi.' }),
  })
  .openapi("DeleteAccountBody");

export const DeletionCheckSchema = z
  .object({
    allowed: z.boolean(),
    requires_password: z.boolean(),
    blockers: z.object({
      active_orders: z.number().int(),
      active_withdrawals: z.number().int(),
      wallet_balance: z.number().int(),
    }),
  })
  .openapi("DeletionCheck");

export type DeleteAccountBody = z.infer<typeof DeleteAccountBodySchema>;
export type DeletionCheck = z.infer<typeof DeletionCheckSchema>;
