import type { OrderStatus } from "@preloved/shared";
import { desc, sql } from "drizzle-orm";
import { db } from "../../db/client";
import { reconciliationRuns } from "../../db/schema";

type Range = { from: Date; to: Date };

const fromOf = (range: Range) => sql`${range.from.toISOString()}::timestamptz`;
const toOf = (range: Range) => sql`${range.to.toISOString()}::timestamptz`;

export type TransactionTotalsRow = { gmv: string; paid_orders: number; fee_revenue: string };

export async function transactionTotals(range: Range): Promise<TransactionTotalsRow> {
  const rows = (await db.execute(sql`
    select
      coalesce((select sum(total_amount) from orders where paid_at >= ${fromOf(range)} and paid_at < ${toOf(range)}), 0) as gmv,
      (select count(*)::int from orders where paid_at >= ${fromOf(range)} and paid_at < ${toOf(range)}) as paid_orders,
      coalesce((select sum(platform_fee_amount) from orders
        where status = 'completed' and completed_at >= ${fromOf(range)} and completed_at < ${toOf(range)}), 0) as fee_revenue
  `)) as unknown as TransactionTotalsRow[];
  return rows[0] ?? { gmv: "0", paid_orders: 0, fee_revenue: "0" };
}

export async function ordersByStatus(range: Range): Promise<Array<{ status: OrderStatus; count: number }>> {
  return (await db.execute(sql`
    select status, count(*)::int as count from orders
    where created_at >= ${fromOf(range)} and created_at < ${toOf(range)}
    group by status
  `)) as unknown as Array<{ status: OrderStatus; count: number }>;
}

export async function dailyPaid(
  range: Range,
): Promise<Array<{ day: string; gmv: string; paid_orders: number }>> {
  return (await db.execute(sql`
    select to_char(paid_at at time zone 'Asia/Jakarta', 'YYYY-MM-DD') as day,
      sum(total_amount) as gmv, count(*)::int as paid_orders
    from orders where paid_at >= ${fromOf(range)} and paid_at < ${toOf(range)}
    group by 1 order by 1
  `)) as unknown as Array<{ day: string; gmv: string; paid_orders: number }>;
}

export type MoneyHeldRow = {
  pending: string;
  available: string;
  locked: string;
  queue_count: number;
  queue_amount: string;
};

export async function moneyHeld(): Promise<MoneyHeldRow> {
  const rows = (await db.execute(sql`
    select
      coalesce((select sum(pending_balance) from wallets), 0) as pending,
      coalesce((select sum(available_balance) from wallets), 0) as available,
      coalesce((select sum(locked_balance) from wallets), 0) as locked,
      (select count(*)::int from withdrawals where status in ('requested', 'processing')) as queue_count,
      coalesce((select sum(amount) from withdrawals where status in ('requested', 'processing')), 0) as queue_amount
  `)) as unknown as MoneyHeldRow[];
  return rows[0] ?? { pending: "0", available: "0", locked: "0", queue_count: 0, queue_amount: "0" };
}

export async function lastReconciliation() {
  const [row] = await db.select().from(reconciliationRuns).orderBy(desc(reconciliationRuns.runAt)).limit(1);
  return row;
}

export type UserListingRow = {
  new_users: number;
  active_sellers: number;
  new_listings: number;
  sold_listings: number;
};

export async function userListingTotals(range: Range): Promise<UserListingRow> {
  const rows = (await db.execute(sql`
    select
      (select count(*)::int from users where created_at >= ${fromOf(range)} and created_at < ${toOf(range)}) as new_users,
      (select count(distinct seller_id)::int from products where status = 'active') as active_sellers,
      (select count(*)::int from products where published_at >= ${fromOf(range)} and published_at < ${toOf(range)}) as new_listings,
      (select count(*)::int from products where sold_at >= ${fromOf(range)} and sold_at < ${toOf(range)}) as sold_listings
  `)) as unknown as UserListingRow[];
  return rows[0] ?? { new_users: 0, active_sellers: 0, new_listings: 0, sold_listings: 0 };
}

export type RiskySellerRow = {
  seller_id: string;
  name: string;
  username: string | null;
  orders: number;
  disputes: number;
  cancellations: number;
};

export async function riskySellers(since: Date, limit: number): Promise<RiskySellerRow[]> {
  return (await db.execute(sql`
    with stats as (
      select o.seller_id,
        count(*)::int as orders,
        count(d.id)::int as disputes,
        count(*) filter (where o.status = 'cancelled')::int as cancellations
      from orders o left join disputes d on d.order_id = o.id
      where o.paid_at >= ${since.toISOString()}::timestamptz
      group by o.seller_id
    )
    select s.seller_id, u.name, u.username, s.orders, s.disputes, s.cancellations
    from stats s join users u on u.id = s.seller_id
    where s.disputes + s.cancellations > 0
    order by (s.disputes + s.cancellations)::numeric / s.orders desc, s.orders desc, s.seller_id
    limit ${limit}
  `)) as unknown as RiskySellerRow[];
}
