import { formatDateTimeWib, formatDateWib, formatRupiah } from "@preloved/shared";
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
            { label: copy.gmv, value: formatRupiah(tx.gmv) },
            { label: copy.paidOrders, value: tx.paid_orders },
            { label: copy.aov, value: formatRupiah(tx.average_order_value) },
            { label: copy.feeRevenue, value: formatRupiah(tx.fee_revenue) },
          ]}
        />
        <div className="grid gap-4 lg:grid-cols-2">
          <DataTable head={[copy.ordersByStatus, copy.count]}>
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
          <DataTable head={[copy.daily, copy.gmv, copy.paidOrders]}>
            {tx.daily.map((row) => (
              <tr key={row.date}>
                <Cell>{formatDateWib(row.date)}</Cell>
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
            { label: copy.pending, value: formatRupiah(money.pending) },
            { label: copy.available, value: formatRupiah(money.available) },
            { label: copy.locked, value: formatRupiah(money.locked) },
            {
              label: adminCopy.nav.withdrawals,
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
            { label: copy.newUsers, value: people.new_users },
            { label: copy.activeSellers, value: people.active_sellers },
            { label: copy.newListings, value: people.new_listings },
            { label: copy.soldListings, value: people.sold_listings },
          ]}
        />
        <h3 className="font-medium">{copy.riskySellers}</h3>
        {people.risky_sellers.length === 0 ? (
          <p className="text-sm text-muted-foreground">{adminCopy.common.empty}</p>
        ) : (
          <DataTable head={[adminCopy.common.user, copy.sellerOrders, copy.disputeRatio, copy.cancelRatio]}>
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
            { label: copy.uptime, value: duration(system.uptime_seconds) },
            { label: copy.requests, value: system.request_count },
            { label: copy.errorRate, value: percent(system.error_rate) },
            { label: copy.failedJobs, value: system.failed_jobs ?? adminCopy.common.none },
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
          <DataTable head={[copy.slowRoutes, copy.requests, copy.errorRate, "p50", "p95"]}>
            {slowRoutes.map((route) => (
              <tr key={route.route}>
                <Cell className="font-mono text-xs">{route.route}</Cell>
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
