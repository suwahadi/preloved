import { z } from "@hono/zod-openapi";
import { orderStatuses } from "@preloved/shared";
import { ReconciliationRunSchema } from "../wallet/schemas";

const money = z.number().int();
const count = z.number().int();

export const dashboardPeriods = ["day", "week", "month"] as const;
export type DashboardPeriod = (typeof dashboardPeriods)[number];

export const DashboardQuerySchema = z.object({ period: z.enum(dashboardPeriods).default("week") });

export const DashboardSchema = z
  .object({
    period: z.enum(dashboardPeriods),
    from: z.string(),
    to: z.string(),
    transactions: z.object({
      gmv: money,
      paid_orders: count,
      average_order_value: money,
      fee_revenue: money,
      orders_by_status: z.array(z.object({ status: z.enum(orderStatuses), label: z.string(), count })),
      daily: z.array(z.object({ date: z.string(), gmv: money, paid_orders: count })),
    }),
    money_held: z.object({
      pending: money,
      available: money,
      locked: money,
      withdrawal_queue: z.object({ count, amount: money }),
      last_reconciliation: ReconciliationRunSchema.nullable(),
    }),
    users_and_listings: z.object({
      new_users: count,
      active_sellers: count,
      new_listings: count,
      sold_listings: count,
      risky_sellers: z.array(
        z.object({
          seller_id: z.uuid(),
          name: z.string(),
          username: z.string().nullable(),
          orders: count,
          disputes: count,
          cancellations: count,
          dispute_ratio: z.number(),
          cancellation_ratio: z.number(),
        }),
      ),
    }),
  })
  .openapi("AdminDashboard");

export const exportTypes = ["orders", "ledger", "withdrawals"] as const;
export type ExportType = (typeof exportTypes)[number];

const wibDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: "Format tanggal YYYY-MM-DD." });

export const ExportParamSchema = z.object({ type: z.enum(exportTypes) });

export const ExportQuerySchema = z
  .object({ from: wibDate, to: wibDate })
  .refine((query) => query.from <= query.to, {
    error: "Tanggal awal harus sebelum tanggal akhir.",
    path: ["to"],
  });

export type Dashboard = z.infer<typeof DashboardSchema>;
export type ExportQuery = z.infer<typeof ExportQuerySchema>;
