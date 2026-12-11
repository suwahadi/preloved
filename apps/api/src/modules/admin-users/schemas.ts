import { z } from "@hono/zod-openapi";
import { orderStatuses, passwordSchema, userRoles, userStatuses } from "@preloved/shared";
import { PaginationQuerySchema } from "../../lib/openapi";

const money = z.number().int();

export const AdminUsersQuerySchema = PaginationQuerySchema.extend({
  q: z.string().trim().max(120).optional(),
  status: z.enum(userStatuses).optional(),
  role: z.enum(userRoles).optional(),
});

export const AdminUserSummarySchema = z
  .object({
    id: z.uuid(),
    name: z.string(),
    email: z.string(),
    username: z.string().nullable(),
    role: z.enum(userRoles),
    status: z.enum(userStatuses),
    email_verified: z.boolean(),
    created_at: z.string(),
    last_login_at: z.string().nullable(),
  })
  .openapi("AdminUserSummary");

export const AdminUserDetailSchema = AdminUserSummarySchema.extend({
  phone: z.string().nullable(),
  suspended_reason: z.string().nullable(),
  wallet: z.object({ pending: money, available: money, locked: money }),
  stats: z.object({
    orders_bought: z.number().int(),
    orders_sold: z.number().int(),
    completed_sales: z.number().int(),
    active_listings: z.number().int(),
    disputes_as_buyer: z.number().int(),
    disputes_as_seller: z.number().int(),
    reports_against: z.number().int(),
  }),
  bank_accounts: z.array(
    z.object({
      id: z.uuid(),
      bank_name: z.string(),
      account_holder_name: z.string(),
      account_number_last4: z.string(),
      is_default: z.boolean(),
      is_verified: z.boolean(),
      shared_account_owners: z.number().int(),
      deleted: z.boolean(),
      created_at: z.string(),
    }),
  ),
  recent_orders: z.array(
    z.object({
      order_number: z.string(),
      role: z.enum(["buying", "selling"]),
      status: z.enum(orderStatuses),
      total_amount: money,
      created_at: z.string(),
    }),
  ),
}).openapi("AdminUserDetail");

export const SuspendBodySchema = z
  .object({ reason: z.string().trim().min(5, { error: "Alasan minimal 5 karakter." }).max(1000) })
  .openapi("SuspendBody");

export const AdminSetPasswordBodySchema = z
  .object({ password: passwordSchema })
  .openapi("AdminSetPasswordBody");

export type AdminUsersQuery = z.infer<typeof AdminUsersQuerySchema>;
export type AdminUserSummary = z.infer<typeof AdminUserSummarySchema>;
export type AdminUserDetail = z.infer<typeof AdminUserDetailSchema>;
