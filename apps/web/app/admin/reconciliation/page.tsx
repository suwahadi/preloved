import { formatRupiah, formatShortDateTimeWib } from "@preloved/shared";
import type { Metadata } from "next";
import { AdminAction } from "@/components/admin/admin-action";
import { AdminPagination, AdminShell, EmptyState, StatusPill } from "@/components/admin/admin-shell";
import { adminQuery, type SearchParams } from "@/lib/admin-query";
import { loadReconciliationRuns } from "@/lib/api/admin";
import { adminCopy } from "@/lib/copy/admin";
import { reconciliationTone } from "@/lib/status-tones";

export const metadata: Metadata = { title: adminCopy.nav.reconciliation };

function summaryValue(key: string, value: unknown): string {
  if (key.endsWith("_total") && (typeof value === "number" || typeof value === "string")) {
    const amount = Number(value);
    if (Number.isFinite(amount)) return formatRupiah(amount);
  }
  if (value !== null && typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export default async function AdminReconciliationPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const { query, page, extra } = adminQuery(await searchParams);
  const result = await loadReconciliationRuns(query);
  const copy = adminCopy.reconciliation;
  return (
    <AdminShell
      active="/admin/reconciliation"
      title={adminCopy.nav.reconciliation}
      actions={<AdminAction kind="reconciliation.run" label={copy.run} variant="default" />}
    >
      {result.data.length === 0 ? (
        <EmptyState>{adminCopy.common.empty}</EmptyState>
      ) : (
        <ul className="flex flex-col gap-3">
          {result.data.map((run) => (
            <li key={run.id} className="flex flex-col gap-2 rounded-lg border border-border p-4">
              <div className="flex flex-wrap items-center gap-3">
                <StatusPill tone={reconciliationTone[run.status]}>
                  {adminCopy.labels.reconciliationStatus[run.status]}
                </StatusPill>
                <time dateTime={run.run_at} className="text-sm">
                  {formatShortDateTimeWib(run.run_at)}
                </time>
              </div>
              <dl className="grid grid-cols-[minmax(0,12rem)_1fr] gap-x-4 gap-y-1 text-sm">
                {Object.entries(run.summary).map(([key, value]) => (
                  <div key={key} className="contents">
                    <dt className="text-muted-foreground">{copy.summaryLabels[key] ?? key}</dt>
                    <dd className="min-w-0 break-words">{summaryValue(key, value)}</dd>
                  </div>
                ))}
              </dl>
              {run.mismatches.length === 0 ? (
                <p className="text-xs text-muted-foreground">{copy.noMismatch}</p>
              ) : (
                <details>
                  <summary className="cursor-pointer text-sm font-medium">
                    {copy.mismatches} ({run.mismatches.length})
                  </summary>
                  <pre className="mt-2 max-h-80 overflow-auto rounded bg-muted p-3 text-xs">
                    {JSON.stringify(run.mismatches, null, 2)}
                  </pre>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
      <AdminPagination
        path="/admin/reconciliation"
        page={page}
        totalPages={result.meta.total_pages}
        extra={extra}
      />
    </AdminShell>
  );
}
