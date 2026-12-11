import {
  adminOrderStatusLabels,
  formatDateTimeWib,
  formatRupiah,
  formatShortDateTimeWib,
} from "@preloved/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminAction } from "@/components/admin/admin-action";
import { AdminPasswordForm } from "@/components/admin/admin-password-form";
import {
  AdminShell,
  Cell,
  DataTable,
  DefinitionList,
  EmptyState,
  Section,
  StatGrid,
  StatusPill,
} from "@/components/admin/admin-shell";
import { WalletAdjustmentForm } from "@/components/admin/wallet-adjustment-form";
import { loadAdminUser } from "@/lib/api/admin";
import { getCurrentUser } from "@/lib/api/server";
import { adminCopy } from "@/lib/copy/admin";
import { orderTone, userTone } from "@/lib/status-tones";

export const metadata: Metadata = { title: adminCopy.nav.users };

const statKeys = [
  "orders_bought",
  "orders_sold",
  "completed_sales",
  "active_listings",
  "disputes_as_buyer",
  "disputes_as_seller",
  "reports_against",
] as const;

export default async function AdminUserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [user, me] = await Promise.all([loadAdminUser(id), getCurrentUser()]);
  if (!user) notFound();
  const copy = adminCopy.users;
  const labels = adminCopy.labels;
  const isSelf = me?.user.id === user.id;
  const canSuspend = user.status === "active" && user.role !== "admin" && !isSelf;
  const canVerify = !user.email_verified && user.status !== "deleted";
  const canSetPassword = !isSelf && user.status !== "deleted";
  return (
    <AdminShell
      active="/admin/users"
      title={user.name}
      actions={
        <div className="flex flex-wrap items-start gap-2">
          {canVerify ? <AdminAction kind="user.verifyEmail" id={user.id} label={copy.verifyEmail} /> : null}
          {canSuspend ? (
            <AdminAction kind="user.suspend" id={user.id} label={copy.suspend} variant="destructive" />
          ) : null}
          {user.status === "suspended" ? (
            <AdminAction kind="user.unsuspend" id={user.id} label={copy.unsuspend} />
          ) : null}
        </div>
      }
    >
      <div className="flex flex-wrap gap-2">
        <StatusPill tone={userTone[user.status]}>{labels.userStatus[user.status]}</StatusPill>
        <StatusPill>{labels.userRole[user.role]}</StatusPill>
      </div>
      <DefinitionList
        items={[
          { label: "Email", value: user.email },
          { label: "Username", value: user.username ? `@${user.username}` : adminCopy.common.none },
          { label: copy.phone, value: user.phone ?? adminCopy.common.none },
          {
            label: copy.emailVerified,
            value: user.email_verified ? adminCopy.common.yes : adminCopy.common.no,
          },
          { label: adminCopy.common.createdAt, value: formatDateTimeWib(user.created_at) },
          {
            label: copy.lastLogin,
            value: user.last_login_at ? formatDateTimeWib(user.last_login_at) : adminCopy.common.none,
          },
          ...(user.suspended_reason ? [{ label: copy.suspendedReason, value: user.suspended_reason }] : []),
          { label: "ID", value: <span className="font-mono text-xs">{user.id}</span> },
        ]}
      />
      {canSetPassword ? (
        <Section title={copy.security}>
          <details className="rounded-lg border border-border p-3">
            <summary className="cursor-pointer text-sm font-medium">{copy.password.title}</summary>
            <div className="mt-3">
              <AdminPasswordForm userId={user.id} userName={user.name} />
            </div>
          </details>
        </Section>
      ) : null}
      <Section title={adminCopy.dashboard.moneyHeld}>
        <StatGrid
          items={[
            { label: adminCopy.dashboard.pending, value: formatRupiah(user.wallet.pending) },
            { label: adminCopy.dashboard.available, value: formatRupiah(user.wallet.available) },
            { label: adminCopy.dashboard.locked, value: formatRupiah(user.wallet.locked) },
          ]}
        />
        <details className="rounded-lg border border-border p-3">
          <summary className="cursor-pointer text-sm font-medium">{copy.adjustment}</summary>
          <div className="mt-3">
            <WalletAdjustmentForm userId={user.id} />
          </div>
        </details>
      </Section>
      <Section title={copy.stats}>
        <StatGrid items={statKeys.map((key) => ({ label: copy.statLabels[key], value: user.stats[key] }))} />
      </Section>
      <Section title={copy.bankAccounts}>
        {user.bank_accounts.length === 0 ? (
          <EmptyState>{adminCopy.common.empty}</EmptyState>
        ) : (
          <DataTable
            head={[
              copy.bankAccounts,
              adminCopy.withdrawals.holder,
              adminCopy.common.status,
              adminCopy.common.actions,
            ]}
          >
            {user.bank_accounts.map((account) => (
              <tr key={account.id}>
                <Cell>
                  {account.bank_name} ****{account.account_number_last4}
                  {account.is_default ? (
                    <span className="text-xs text-muted-foreground"> · {copy.defaultAccount}</span>
                  ) : null}
                  {account.deleted ? (
                    <span className="text-xs text-muted-foreground"> · {copy.deletedAccount}</span>
                  ) : null}
                </Cell>
                <Cell>{account.account_holder_name}</Cell>
                <Cell>
                  <span className="flex flex-wrap gap-1">
                    <StatusPill tone={account.is_verified ? "success" : "warning"}>
                      {account.is_verified
                        ? adminCopy.withdrawals.verified
                        : adminCopy.withdrawals.unverified}
                    </StatusPill>
                    {account.shared_account_owners > 0 ? (
                      <StatusPill tone="danger">
                        {adminCopy.withdrawals.sharedOwners(account.shared_account_owners)}
                      </StatusPill>
                    ) : null}
                  </span>
                </Cell>
                <Cell>
                  {!account.is_verified && !account.deleted ? (
                    <AdminAction
                      kind="bank.verify"
                      id={account.id}
                      label={adminCopy.withdrawals.verifyBank}
                    />
                  ) : null}
                </Cell>
              </tr>
            ))}
          </DataTable>
        )}
      </Section>
      <Section title={copy.recentOrders}>
        {user.recent_orders.length === 0 ? (
          <EmptyState>{adminCopy.common.empty}</EmptyState>
        ) : (
          <DataTable
            head={[
              adminCopy.orders.order,
              adminCopy.common.status,
              adminCopy.orders.total,
              adminCopy.common.createdAt,
            ]}
          >
            {user.recent_orders.map((order) => (
              <tr key={order.order_number}>
                <Cell>
                  <Link
                    href={`/admin/orders/${order.order_number}`}
                    className="whitespace-nowrap font-mono hover:underline"
                  >
                    {order.order_number}
                  </Link>
                  <span className="block text-xs text-muted-foreground">
                    {order.role === "buying" ? adminCopy.orders.buyer : adminCopy.orders.seller}
                  </span>
                </Cell>
                <Cell>
                  <StatusPill tone={orderTone[order.status]}>
                    {adminOrderStatusLabels[order.status]}
                  </StatusPill>
                </Cell>
                <Cell>{formatRupiah(order.total_amount)}</Cell>
                <Cell className="whitespace-nowrap">{formatShortDateTimeWib(order.created_at)}</Cell>
              </tr>
            ))}
          </DataTable>
        )}
      </Section>
    </AdminShell>
  );
}
