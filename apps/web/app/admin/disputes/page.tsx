import { disputeStatuses, disputeStatusLabels, formatRupiah, formatShortDateTimeWib } from "@preloved/shared";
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
import { loadAdminDisputes } from "@/lib/api/admin";
import { adminCopy } from "@/lib/copy/admin";

export const metadata: Metadata = { title: adminCopy.nav.disputes };

export default async function AdminDisputesPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { query, page, values, extra } = adminQuery(await searchParams, { status: disputeStatuses });
  const result = await loadAdminDisputes(query);
  const copy = adminCopy.disputes;
  return (
    <AdminShell active="/admin/disputes" title={adminCopy.nav.disputes}>
      <FilterLinks
        path="/admin/disputes"
        param="status"
        active={values.status ?? null}
        options={[
          { value: null, label: adminCopy.common.all },
          ...disputeStatuses.map((status) => ({ value: status, label: disputeStatusLabels[status] })),
        ]}
      />
      {result.data.length === 0 ? (
        <EmptyState>{adminCopy.common.empty}</EmptyState>
      ) : (
        <DataTable
          head={[copy.order, copy.parties, adminCopy.reports.reason, copy.due, adminCopy.common.status]}
        >
          {result.data.map((dispute) => (
            <tr key={dispute.id}>
              <Cell>
                <Link
                  href={`/admin/disputes/${dispute.id}`}
                  className="whitespace-nowrap font-mono font-medium hover:underline"
                >
                  {dispute.order_number}
                </Link>
                <span className="block text-xs text-muted-foreground">
                  {dispute.product_title} · {formatRupiah(dispute.total_amount)}
                </span>
              </Cell>
              <Cell>
                {dispute.buyer.name}
                <span className="block text-xs text-muted-foreground">→ {dispute.seller.name}</span>
              </Cell>
              <Cell>{dispute.reason_label}</Cell>
              <Cell className="whitespace-nowrap">
                {dispute.seller_responded_at
                  ? formatShortDateTimeWib(dispute.seller_responded_at)
                  : formatShortDateTimeWib(dispute.seller_response_due_at)}
              </Cell>
              <Cell>
                <StatusPill
                  tone={dispute.status === "resolved" || dispute.status === "withdrawn" ? "neutral" : "warn"}
                >
                  {dispute.status_label}
                </StatusPill>
              </Cell>
            </tr>
          ))}
        </DataTable>
      )}
      <AdminPagination
        path="/admin/disputes"
        page={page}
        totalPages={result.meta.total_pages}
        extra={extra}
      />
    </AdminShell>
  );
}
