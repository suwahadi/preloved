import { z } from "@hono/zod-openapi";
import {
  ledgerDirections,
  ledgerEntryTypes,
  reconciliationStatuses,
  walletBuckets,
  withdrawalStatuses,
} from "@preloved/shared";
import { CursorQuerySchema, PaginationQuerySchema } from "../../lib/openapi";

const money = z.number().int();

export const WalletSchema = z
  .object({
    pending: money,
    available: money,
    locked: money,
    total_earnings: money,
    completed_sales: z.number().int(),
    rules: z.object({
      min_withdrawal: money,
      admin_fee: money,
      max_daily: money.nullable(),
      withdrawn_today: money,
      has_active_withdrawal: z.boolean(),
    }),
  })
  .openapi("Wallet");

export const LedgerEntrySchema = z
  .object({
    id: z.uuid(),
    bucket: z.enum(walletBuckets),
    direction: z.enum(ledgerDirections),
    amount: money,
    balance_after: money,
    entry_type: z.enum(ledgerEntryTypes),
    reference_type: z.string(),
    reference_id: z.uuid(),
    order_number: z.string().nullable(),
    description: z.string(),
    created_at: z.string(),
  })
  .openapi("LedgerEntry");

export const LedgerQuerySchema = CursorQuerySchema.extend({
  bucket: z.enum(walletBuckets).optional(),
});

export const BankSnapshotSchema = z.object({
  bank_code: z.string(),
  bank_name: z.string(),
  account_holder_name: z.string(),
  account_number_last4: z.string(),
});

export const WithdrawalSchema = z
  .object({
    id: z.uuid(),
    amount: money,
    admin_fee: money,
    net_amount: money,
    status: z.enum(withdrawalStatuses),
    bank_account: BankSnapshotSchema,
    rejection_reason: z.string().nullable(),
    has_proof: z.boolean(),
    proof_url: z.string().nullable(),
    processing_started_at: z.string().nullable(),
    processed_at: z.string().nullable(),
    created_at: z.string(),
  })
  .openapi("Withdrawal");

export const WithdrawalsQuerySchema = PaginationQuerySchema.extend({
  status: z.enum(withdrawalStatuses).optional(),
});

export const WithdrawalBodySchema = z
  .object({
    bank_account_id: z.uuid(),
    amount: z.number().int().positive().max(1_000_000_000_000),
  })
  .openapi("WithdrawalBody");

export const AdminWithdrawalSchema = WithdrawalSchema.extend({
  user: z.object({ id: z.uuid(), name: z.string(), email: z.string(), username: z.string().nullable() }),
  bank_account_id: z.uuid(),
  bank_account_verified: z.boolean(),
  shared_account_owners: z.number().int(),
  first_withdrawal_to_account: z.boolean(),
  processed_by: z.string().nullable(),
}).openapi("AdminWithdrawal");

export const AdminWithdrawalDetailSchema = AdminWithdrawalSchema.extend({
  account_number: z.string(),
  wallet: z.object({ pending: money, available: money, locked: money }),
}).openapi("AdminWithdrawalDetail");

export const ReasonBodySchema = z
  .object({ reason: z.string().trim().min(3, { error: "Alasan minimal 3 karakter." }).max(1000) })
  .openapi("ReasonBody");

export const OptionalReasonBodySchema = z
  .object({ reason: z.string().trim().max(1000).optional() })
  .openapi("OptionalReasonBody");

export const AdjustmentBodySchema = z
  .object({
    bucket: z.enum(walletBuckets),
    direction: z.enum(ledgerDirections),
    amount: z.number().int().positive().max(1_000_000_000_000),
    reason: z.string().trim().min(10, { error: "Alasan minimal 10 karakter." }).max(1000),
  })
  .openapi("AdjustmentBody");

export const AdjustmentResultSchema = z
  .object({
    adjustment_id: z.uuid(),
    user_id: z.uuid(),
    bucket: z.enum(walletBuckets),
    direction: z.enum(ledgerDirections),
    amount: money,
    wallet: z.object({ pending: money, available: money, locked: money }),
  })
  .openapi("AdjustmentResult");

export const ReconciliationRunSchema = z
  .object({
    id: z.uuid(),
    run_at: z.string(),
    status: z.enum(reconciliationStatuses),
    summary: z.record(z.string(), z.unknown()),
    mismatches: z.array(z.record(z.string(), z.unknown())),
  })
  .openapi("ReconciliationRun");

export const UserIdParamSchema = z.object({ userId: z.uuid() });

export type Wallet = z.infer<typeof WalletSchema>;
export type LedgerEntry = z.infer<typeof LedgerEntrySchema>;
export type LedgerQuery = z.infer<typeof LedgerQuerySchema>;
export type Withdrawal = z.infer<typeof WithdrawalSchema>;
export type WithdrawalsQuery = z.infer<typeof WithdrawalsQuerySchema>;
export type WithdrawalBody = z.infer<typeof WithdrawalBodySchema>;
export type AdminWithdrawal = z.infer<typeof AdminWithdrawalSchema>;
export type AdminWithdrawalDetail = z.infer<typeof AdminWithdrawalDetailSchema>;
export type AdjustmentBody = z.infer<typeof AdjustmentBodySchema>;
export type AdjustmentResult = z.infer<typeof AdjustmentResultSchema>;
export type ReconciliationRun = z.infer<typeof ReconciliationRunSchema>;
