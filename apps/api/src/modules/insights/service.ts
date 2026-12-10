import {
  addDays,
  adminOrderStatusLabels,
  orderStatuses,
  startOfWibDay,
  toWibIso,
  wibDayKey,
} from "@preloved/shared";
import { now } from "../../lib/time/clock";
import { presentRun } from "../wallet/reconcile";
import * as repository from "./repository";
import type { Dashboard, DashboardPeriod } from "./schemas";

const PERIOD_DAYS: Record<DashboardPeriod, number> = { day: 1, week: 7, month: 30 };
const RISK_WINDOW_DAYS = 90;
const RISKY_SELLER_LIMIT = 20;

export function periodRange(period: DashboardPeriod, at: Date): { from: Date; to: Date } {
  const to = addDays(startOfWibDay(at), 1);
  return { from: addDays(to, -PERIOD_DAYS[period]), to };
}

function ratio(part: number, total: number): number {
  return total === 0 ? 0 : Math.round((part / total) * 10_000) / 10_000;
}

export async function getDashboard(period: DashboardPeriod): Promise<Dashboard> {
  const at = now();
  const range = periodRange(period, at);
  const [totals, statuses, daily, held, lastRun, people, risky] = await Promise.all([
    repository.transactionTotals(range),
    repository.ordersByStatus(range),
    repository.dailyPaid(range),
    repository.moneyHeld(),
    repository.lastReconciliation(),
    repository.userListingTotals(range),
    repository.riskySellers(addDays(at, -RISK_WINDOW_DAYS), RISKY_SELLER_LIMIT),
  ]);
  const gmv = Number(totals.gmv);
  const statusCounts = new Map(statuses.map((row) => [row.status, row.count]));
  const dailyByKey = new Map(daily.map((row) => [row.day, row]));
  const days: Dashboard["transactions"]["daily"] = [];
  for (let cursor = range.from; cursor < range.to; cursor = addDays(cursor, 1)) {
    const key = wibDayKey(cursor);
    const row = dailyByKey.get(key);
    days.push({ date: key, gmv: Number(row?.gmv ?? 0), paid_orders: row?.paid_orders ?? 0 });
  }
  return {
    period,
    from: toWibIso(range.from),
    to: toWibIso(range.to),
    transactions: {
      gmv,
      paid_orders: totals.paid_orders,
      average_order_value: totals.paid_orders === 0 ? 0 : Math.round(gmv / totals.paid_orders),
      fee_revenue: Number(totals.fee_revenue),
      orders_by_status: orderStatuses.map((status) => ({
        status,
        label: adminOrderStatusLabels[status],
        count: statusCounts.get(status) ?? 0,
      })),
      daily: days,
    },
    money_held: {
      pending: Number(held.pending),
      available: Number(held.available),
      locked: Number(held.locked),
      withdrawal_queue: { count: held.queue_count, amount: Number(held.queue_amount) },
      last_reconciliation: lastRun ? presentRun(lastRun) : null,
    },
    users_and_listings: {
      ...people,
      risky_sellers: risky.map((row) => ({
        ...row,
        dispute_ratio: ratio(row.disputes, row.orders),
        cancellation_ratio: ratio(row.cancellations, row.orders),
      })),
    },
  };
}
