import {
  formatRupiah,
  formatShortDateTimeWib,
  withdrawalStatuses,
  withdrawalStatusLabels,
} from "@preloved/shared";
import type { Metadata } from "next";
import Link from "next/link";
import {
  AdminPagination,
  AdminShell,
  Cell,
  DataTable,
  EmptyState,
  FilterLinks,
  StatusPill,
} from "@/components/admin/admin-shell";
import { adminQuery, type SearchParams } from "@/lib/admin-query";
import { loadAdminWithdrawals } from "@/lib/api/admin";
import { adminCopy } from "@/lib/copy/admin";

export const metadata: Metadata = { title: adminCopy.nav.withdrawals };

export default async function AdminWithdrawalsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { query, page, values, extra } = adminQuery(await searchParams, { status: withdrawalStatuses });
  const result = await loadAdminWithdrawals(query);
  const copy = adminCopy.withdrawals;
  return (
    <AdminShell active="/admin/withdrawals" title={adminCopy.nav.withdrawals}>
      <FilterLinks
        path="/admin/withdrawals"
        param="status"
        active={values.status ?? null}
        options={[
          { value: null, label: adminCopy.common.all },
          ...withdrawalStatuses.map((status) => ({ value: status, label: withdrawalStatusLabels[status] })),
        ]}
      />
      {result.data.length === 0 ? (
        <EmptyState>{adminCopy.common.empty}</EmptyState>
      ) : (
        <DataTable
          head={[
            adminCopy.common.createdAt,
            copy.requester,
            adminCopy.common.amount,
            copy.bank,
            adminCopy.common.status,
          ]}
        >
          {result.data.map((withdrawal) => (
            <tr key={withdrawal.id}>
              <Cell>
                <Link
                  href={`/admin/withdrawals/${withdrawal.id}`}
                  className="whitespace-nowrap font-medium hover:underline"
                >
                  {formatShortDateTimeWib(withdrawal.created_at)}
                </Link>
              </Cell>
              <Cell>
                {withdrawal.user.name}
                <span className="block text-xs text-muted-foreground">{withdrawal.user.email}</span>
              </Cell>
              <Cell>
                {formatRupiah(withdrawal.amount)}
                <span className="block text-xs text-muted-foreground">
                  {copy.net}: {formatRupiah(withdrawal.net_amount)}
                </span>
              </Cell>
              <Cell>
                {withdrawal.bank_account.bank_name} ****{withdrawal.bank_account.account_number_last4}
                <span className="mt-1 flex flex-wrap gap-1">
                  {withdrawal.bank_account_verified ? null : (
                    <StatusPill tone="warn">{copy.unverified}</StatusPill>
                  )}
                  {withdrawal.shared_account_owners > 0 ? (
                    <StatusPill tone="bad">{copy.sharedOwners(withdrawal.shared_account_owners)}</StatusPill>
                  ) : null}
                  {withdrawal.first_withdrawal_to_account ? (
                    <StatusPill tone="warn">{copy.firstToAccount}</StatusPill>
                  ) : null}
                </span>
              </Cell>
              <Cell>
                <StatusPill
                  tone={
                    withdrawal.status === "completed"
                      ? "good"
                      : withdrawal.status === "rejected"
                        ? "bad"
                        : "warn"
                  }
                >
                  {withdrawalStatusLabels[withdrawal.status]}
                </StatusPill>
              </Cell>
            </tr>
          ))}
        </DataTable>
      )}
      <AdminPagination
        path="/admin/withdrawals"
        page={page}
        totalPages={result.meta.total_pages}
        extra={extra}
      />
    </AdminShell>
  );
}
