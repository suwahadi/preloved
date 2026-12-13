import { formatRupiah, formatShortDateTimeWib, formatShortDateWib } from "@preloved/shared";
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
import {
  AdminShell,
  Cell,
  DataTable,
  FilterLinks,
  Section,
  StatGrid,
  StatusPill,
} from "@/components/admin/admin-shell";
import { EmptyNote } from "@/components/ui/empty-note";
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
        {copy.range(formatShortDateTimeWib(dashboard.from), formatShortDateTimeWib(dashboard.to))}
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
          <DataTable fit stack={false} head={[copy.ordersByStatus, copy.count]}>
            {tx.orders_by_status.map((row) => (
              <tr key={row.status}>
                <Cell>
                  <Link href={`/admin/orders?status=${row.status}`} className="hover:underline">
                    {row.label}
                  </Link>
                </Cell>
                <Cell>{row.count}</Cell>
              </tr>
            ))}
          </DataTable>
          <DataTable fit stack={false} head={[copy.daily, copy.gmv, copy.paidOrders]}>
            {tx.daily.map((row) => (
              <tr key={row.date}>
                <Cell className="whitespace-nowrap">{formatShortDateWib(row.date)}</Cell>
                <Cell>{formatRupiah(row.gmv)}</Cell>
                <Cell>{row.paid_orders}</Cell>
              </tr>
            ))}
          </DataTable>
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
                <Link href="/admin/withdrawals?status=requested" className="hover:underline">
                  {formatRupiah(money.withdrawal_queue.amount)}
                  <span className="block text-xs font-normal text-muted-foreground">
                    {copy.withdrawalQueue(money.withdrawal_queue.count)}
                  </span>
                </Link>
              ),
            },
          ]}
        />
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span className="text-muted-foreground">{copy.lastReconciliation}</span>
          {last ? (
            <Link href="/admin/reconciliation" className="flex flex-wrap items-center gap-2 hover:underline">
              <StatusPill tone={reconciliationTone[last.status]}>
                {adminCopy.labels.reconciliationStatus[last.status]}
              </StatusPill>
              <span className="whitespace-nowrap">{formatShortDateTimeWib(last.run_at)}</span>
            </Link>
          ) : (
            <span>{copy.noReconciliation}</span>
          )}
        </div>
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
        <h3 className="mt-2 text-sm font-semibold text-muted-foreground">{copy.riskySellers}</h3>
        {people.risky_sellers.length === 0 ? (
          <EmptyNote className="p-6">{copy.noRiskySellers}</EmptyNote>
        ) : (
          <DataTable
            fit
            head={[adminCopy.common.user, copy.sellerOrders, copy.disputeRatio, copy.cancelRatio]}
          >
            {people.risky_sellers.map((seller) => (
              <tr key={seller.seller_id}>
                <Cell>
                  <Link href={`/admin/users/${seller.seller_id}`} className="hover:underline">
                    {seller.name}
                  </Link>
                  {seller.username ? (
                    <span className="text-muted-foreground"> @{seller.username}</span>
                  ) : null}
                </Cell>
                <Cell>{seller.orders}</Cell>
                <Cell>
                  {percent(seller.dispute_ratio)} ({seller.disputes})
                </Cell>
                <Cell>
                  {percent(seller.cancellation_ratio)} ({seller.cancellations})
                </Cell>
              </tr>
            ))}
          </DataTable>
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
        <div className="flex flex-col gap-2 text-sm sm:flex-row sm:flex-wrap sm:items-center">
          <span className="text-muted-foreground">{copy.checks}</span>
          <span className="flex flex-wrap gap-2">
            {(["database", "storage", "jobs"] as const).map((check) => (
              <StatusPill key={check} tone={system.checks[check] ? "success" : "danger"}>
                {copy.checkLabels[check]} · {system.checks[check] ? copy.healthy : copy.unhealthy}
              </StatusPill>
            ))}
          </span>
          <span className="text-muted-foreground sm:ml-auto">
            {copy.release}: {system.release ?? adminCopy.common.none}
          </span>
        </div>
        {slowRoutes.length > 0 ? (
          <DataTable fit head={[copy.slowRoutes, copy.requests, copy.errorRate, "p50", "p95"]}>
            {slowRoutes.map((route) => (
              <tr key={route.route}>
                <Cell className="break-all font-mono text-xs">{route.route}</Cell>
                <Cell>{route.count}</Cell>
                <Cell>{percent(route.error_rate)}</Cell>
                <Cell>{route.p50_ms} ms</Cell>
                <Cell>{route.p95_ms} ms</Cell>
              </tr>
            ))}
          </DataTable>
        ) : null}
      </Section>
    </AdminShell>
  );
}
