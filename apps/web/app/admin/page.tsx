import { formatDateTimeWib, formatDateWib, formatRupiah } from "@preloved/shared";
import {
  Activity,
  Banknote,
  Clock,
  Coins,
  Hourglass,
  Lock,
  PackageCheck,
  PackagePlus,
  Receipt,
  ServerCrash,
  ShoppingBag,
  Store,
  TrendingUp,
  TriangleAlert,
  UserPlus,
  Wallet,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AdminShell, FilterLinks, Section, StatGrid, StatusPill } from "@/components/admin/admin-shell";
import { DashboardTable } from "@/components/admin/dashboard-table";
import { adminQuery, type SearchParams } from "@/lib/admin-query";
import { type DashboardPeriod, loadAdminDashboard, loadSystemMetrics } from "@/lib/api/admin";
import { adminCopy } from "@/lib/copy/admin";
import { reconciliationTone } from "@/lib/status-tones";

export const metadata: Metadata = { title: adminCopy.nav.dashboard };

const periods = ["day", "week", "month"] as const;

function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

function duration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${hours} jam ${minutes} menit`;
}

export default async function AdminDashboardPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { values } = adminQuery(await searchParams, { period: periods });
  const period: DashboardPeriod = (values.period as DashboardPeriod | null) ?? "week";
  const [dashboard, system] = await Promise.all([loadAdminDashboard(period), loadSystemMetrics()]);
  const { transactions: tx, money_held: money, users_and_listings: people } = dashboard;
  const copy = adminCopy.dashboard;
  const last = money.last_reconciliation;
  const slowRoutes = [...system.routes].sort((a, b) => b.p95_ms - a.p95_ms).slice(0, 8);
  return (
    <AdminShell active="/admin" title={adminCopy.nav.dashboard}>
      <FilterLinks
        path="/admin"
        param="period"
        active={period}
        options={periods.map((value) => ({ value, label: copy.periods[value] }))}
      />
      <p className="text-sm text-muted-foreground">
        {copy.range(formatDateTimeWib(dashboard.from), formatDateTimeWib(dashboard.to))}
      </p>
      <Section title={copy.transactions}>
        <StatGrid
          items={[
            { label: copy.gmv, value: formatRupiah(tx.gmv), icon: TrendingUp },
            { label: copy.paidOrders, value: tx.paid_orders, icon: ShoppingBag },
            { label: copy.aov, value: formatRupiah(tx.average_order_value), icon: Receipt },
            { label: copy.feeRevenue, value: formatRupiah(tx.fee_revenue), icon: Coins },
          ]}
        />
        <div className="grid gap-4 lg:grid-cols-2">
          <DashboardTable
            head={[copy.ordersByStatus, copy.count]}
            rows={tx.orders_by_status.map((row) => ({
              key: row.status,
              cells: [
                <Link key="status" href={`/admin/orders?status=${row.status}`} className="hover:underline">
                  {row.label}
                </Link>,
                row.count,
              ],
            }))}
          />
          <DashboardTable
            head={[copy.daily, copy.gmv, copy.paidOrders]}
            rows={tx.daily.map((row) => ({
              key: row.date,
              cells: [formatDateWib(row.date), formatRupiah(row.gmv), row.paid_orders],
            }))}
          />
        </div>
      </Section>
      <Section title={copy.moneyHeld}>
        <StatGrid
          items={[
            { label: copy.pending, value: formatRupiah(money.pending), icon: Hourglass },
            { label: copy.available, value: formatRupiah(money.available), icon: Wallet },
            { label: copy.locked, value: formatRupiah(money.locked), icon: Lock },
            {
              label: adminCopy.nav.withdrawals,
              icon: Banknote,
              value: (
                <Link href="/admin/withdrawals?status=requested" className="text-sm hover:underline">
                  {copy.withdrawalQueue(
                    money.withdrawal_queue.count,
                    formatRupiah(money.withdrawal_queue.amount),
                  )}
                </Link>
              ),
            },
          ]}
        />
        <p className="text-sm">
          {copy.lastReconciliation}:{" "}
          {last ? (
            <Link href="/admin/reconciliation" className="hover:underline">
              <StatusPill tone={reconciliationTone[last.status]}>
                {adminCopy.labels.reconciliationStatus[last.status]}
              </StatusPill>{" "}
              {formatDateTimeWib(last.run_at)}
            </Link>
          ) : (
            copy.noReconciliation
          )}
        </p>
      </Section>
      <Section title={copy.usersListings}>
        <StatGrid
          items={[
            { label: copy.newUsers, value: people.new_users, icon: UserPlus },
            { label: copy.activeSellers, value: people.active_sellers, icon: Store },
            { label: copy.newListings, value: people.new_listings, icon: PackagePlus },
            { label: copy.soldListings, value: people.sold_listings, icon: PackageCheck },
          ]}
        />
        <h3 className="font-medium">{copy.riskySellers}</h3>
        {people.risky_sellers.length === 0 ? (
          <p className="text-sm text-muted-foreground">{adminCopy.common.empty}</p>
        ) : (
          <DashboardTable
            head={[adminCopy.common.user, copy.sellerOrders, copy.disputeRatio, copy.cancelRatio]}
            rows={people.risky_sellers.map((seller) => ({
              key: seller.seller_id,
              cells: [
                <span key="seller">
                  <Link href={`/admin/users/${seller.seller_id}`} className="hover:underline">
                    {seller.name}
                  </Link>
                  {seller.username ? (
                    <span className="text-muted-foreground"> @{seller.username}</span>
                  ) : null}
                </span>,
                seller.orders,
                `${percent(seller.dispute_ratio)} (${seller.disputes})`,
                `${percent(seller.cancellation_ratio)} (${seller.cancellations})`,
              ],
            }))}
          />
        )}
      </Section>
      <Section title={copy.system}>
        <StatGrid
          items={[
            { label: copy.uptime, value: duration(system.uptime_seconds), icon: Clock },
            { label: copy.requests, value: system.request_count, icon: Activity },
            { label: copy.errorRate, value: percent(system.error_rate), icon: TriangleAlert },
            { label: copy.failedJobs, value: system.failed_jobs ?? adminCopy.common.none, icon: ServerCrash },
          ]}
        />
        <p className="flex flex-wrap items-center gap-2 text-sm">
          {copy.checks}:
          {(["database", "storage", "jobs"] as const).map((check) => (
            <StatusPill key={check} tone={system.checks[check] ? "success" : "danger"}>
              {check} · {system.checks[check] ? copy.healthy : copy.unhealthy}
            </StatusPill>
          ))}
          <span className="text-muted-foreground">
            {copy.release}: {system.release ?? adminCopy.common.none}
          </span>
        </p>
        {slowRoutes.length > 0 ? (
          <DashboardTable
            head={[copy.slowRoutes, copy.requests, copy.errorRate, "p50", "p95"]}
            rows={slowRoutes.map((route) => ({
              key: route.route,
              cells: [
                <span key="route" className="break-all font-mono text-xs">
                  {route.route}
                </span>,
                route.count,
                percent(route.error_rate),
                `${route.p50_ms} ms`,
                `${route.p95_ms} ms`,
              ],
            }))}
          />
        ) : null}
      </Section>
    </AdminShell>
  );
}
