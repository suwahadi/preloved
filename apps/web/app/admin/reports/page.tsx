import {
  formatShortDateTimeWib,
  reportReasonLabels,
  reportStatuses,
  reportTargetTypes,
} from "@preloved/shared";
import type { Metadata } from "next";
import Link from "next/link";
import {
  AdminPagination,
  AdminShell,
  Cell,
  DataTable,
  EmptyState,
  FilterGroup,
  FilterLinks,
  StatusPill,
} from "@/components/admin/admin-shell";
import { ALL_FILTER, adminQuery, type SearchParams } from "@/lib/admin-query";
import { loadAdminReports } from "@/lib/api/admin";
import { adminCopy } from "@/lib/copy/admin";
import { reportTone } from "@/lib/status-tones";

export const metadata: Metadata = { title: adminCopy.nav.reports };

export default async function AdminReportsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { query, page, values, extra } = adminQuery(
    await searchParams,
    { status: reportStatuses, target_type: reportTargetTypes },
    [],
    { status: "open" },
  );
  const result = await loadAdminReports(query);
  const labels = adminCopy.labels;
  const copy = adminCopy.reports;
  return (
    <AdminShell active="/admin/reports" title={adminCopy.nav.reports}>
      <FilterGroup>
        <FilterLinks
          path="/admin/reports"
          param="status"
          label={adminCopy.common.status}
          selectLabel={adminCopy.common.status}
          active={values.status ?? null}
          extra={values.target_type ? { target_type: values.target_type } : {}}
          options={[
            { value: ALL_FILTER, label: adminCopy.common.all },
            ...reportStatuses.map((status) => ({ value: status, label: labels.reportStatus[status] })),
          ]}
        />
        <FilterLinks
          path="/admin/reports"
          param="target_type"
          label={copy.target}
          selectLabel={copy.target}
          active={values.target_type ?? null}
          extra={values.status ? { status: values.status } : {}}
          options={[
            { value: null, label: adminCopy.common.all },
            ...reportTargetTypes.map((type) => ({ value: type, label: labels.reportTarget[type] })),
          ]}
        />
      </FilterGroup>
      {result.data.length === 0 ? (
        <EmptyState>{adminCopy.common.empty}</EmptyState>
      ) : (
        <DataTable head={[copy.target, copy.reason, copy.reporter, adminCopy.common.status]}>
          {result.data.map((report) => (
            <tr key={report.id}>
              <Cell>
                <Link href={`/admin/reports/${report.id}`} className="font-medium hover:underline">
                  {labels.reportTarget[report.target_type]}: {report.target_label ?? report.target_id}
                </Link>
                <span className="block whitespace-nowrap text-xs text-muted-foreground">
                  {formatShortDateTimeWib(report.created_at)}
                </span>
              </Cell>
              <Cell>
                {reportReasonLabels[report.reason]}
                {report.note ? (
                  <span className="block text-xs text-muted-foreground">{report.note}</span>
                ) : null}
              </Cell>
              <Cell>
                {report.reporter.name}
                <span className="block text-xs text-muted-foreground">{report.reporter.email}</span>
              </Cell>
              <Cell>
                <StatusPill tone={reportTone[report.status]}>{labels.reportStatus[report.status]}</StatusPill>
              </Cell>
            </tr>
          ))}
        </DataTable>
      )}
      <AdminPagination path="/admin/reports" page={page} totalPages={result.meta.total_pages} extra={extra} />
    </AdminShell>
  );
}
