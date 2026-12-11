import { formatShortDateTimeWib } from "@preloved/shared";
import type { Metadata } from "next";
import { AdminPagination, AdminShell, Cell, DataTable, EmptyState } from "@/components/admin/admin-shell";
import { MobileFilterToggle } from "@/components/admin/mobile-filter-toggle";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { adminQuery, isIsoDate, type SearchParams } from "@/lib/admin-query";
import { loadAuditLogs } from "@/lib/api/admin";
import { adminCopy } from "@/lib/copy/admin";

export const metadata: Metadata = { title: adminCopy.nav.auditLogs };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function snapshot(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return JSON.stringify(value, null, 2);
}

export default async function AdminAuditLogsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { page, values } = adminQuery(await searchParams, {}, [
    "admin_id",
    "action",
    "target_type",
    "target_id",
    "from",
    "to",
  ]);
  const filters: Record<string, string> = {};
  if (values.admin_id && UUID_PATTERN.test(values.admin_id)) filters.admin_id = values.admin_id;
  for (const name of ["action", "target_type", "target_id"] as const) {
    const value = values[name];
    if (value) filters[name] = value.slice(0, name === "target_type" ? 30 : 60);
  }
  if (isIsoDate(values.from ?? null)) filters.from = values.from as string;
  if (isIsoDate(values.to ?? null)) filters.to = values.to as string;
  const result = await loadAuditLogs({ ...filters, ...(page > 1 ? { page: String(page) } : {}) });
  const copy = adminCopy.audit;
  return (
    <AdminShell active="/admin/audit-logs" title={adminCopy.nav.auditLogs}>
      <MobileFilterToggle activeCount={Object.keys(filters).length}>
        <form
          action="/admin/audit-logs"
          method="get"
          className="grid gap-3 rounded-lg border border-border p-4 sm:grid-cols-3"
        >
          <FormField
            id="audit-action"
            name="action"
            label={copy.action}
            defaultValue={filters.action ?? ""}
          />
          <FormField
            id="audit-target-type"
            name="target_type"
            label={copy.targetType}
            defaultValue={filters.target_type ?? ""}
          />
          <FormField
            id="audit-target-id"
            name="target_id"
            label={copy.targetId}
            defaultValue={filters.target_id ?? ""}
          />
          <FormField
            id="audit-admin"
            name="admin_id"
            label={`${copy.admin} (ID)`}
            defaultValue={filters.admin_id ?? ""}
          />
          <FormField
            id="audit-from"
            name="from"
            type="date"
            label={copy.from}
            defaultValue={filters.from ?? ""}
          />
          <FormField id="audit-to" name="to" type="date" label={copy.to} defaultValue={filters.to ?? ""} />
          <Button
            type="submit"
            variant="outline"
            className="w-full sm:col-span-3 sm:w-auto sm:justify-self-end"
          >
            {copy.apply}
          </Button>
        </form>
      </MobileFilterToggle>
      {result.data.length === 0 ? (
        <EmptyState>{adminCopy.common.empty}</EmptyState>
      ) : (
        <DataTable head={[adminCopy.common.createdAt, copy.admin, copy.action, copy.target, copy.changes]}>
          {result.data.map((log) => {
            const before = snapshot(log.before);
            const after = snapshot(log.after);
            return (
              <tr key={log.id}>
                <Cell className="whitespace-nowrap">
                  {formatShortDateTimeWib(log.created_at)}
                  {log.ip_address ? (
                    <span className="block text-xs text-muted-foreground">
                      {copy.ip}: {log.ip_address}
                    </span>
                  ) : null}
                </Cell>
                <Cell>
                  {log.admin.name}
                  <span className="block text-xs text-muted-foreground">{log.admin.email}</span>
                </Cell>
                <Cell className="text-xs">
                  <span className="font-mono [overflow-wrap:anywhere]">{log.action}</span>
                </Cell>
                <Cell className="text-xs">
                  {log.target_type}
                  {log.target_id ? (
                    <span className="block font-mono text-muted-foreground">{log.target_id}</span>
                  ) : null}
                </Cell>
                <Cell className="max-w-md text-xs">
                  {log.reason ? (
                    <p>
                      {adminCopy.common.reason}: {log.reason}
                    </p>
                  ) : null}
                  {before || after ? (
                    <details>
                      <summary className="cursor-pointer text-primary">{copy.viewChanges}</summary>
                      {before ? (
                        <>
                          <p className="mt-1 font-medium">{copy.before}</p>
                          <pre className="max-h-48 overflow-auto rounded bg-muted p-2">{before}</pre>
                        </>
                      ) : null}
                      {after ? (
                        <>
                          <p className="mt-1 font-medium">{copy.after}</p>
                          <pre className="max-h-48 overflow-auto rounded bg-muted p-2">{after}</pre>
                        </>
                      ) : null}
                    </details>
                  ) : null}
                </Cell>
              </tr>
            );
          })}
        </DataTable>
      )}
      <AdminPagination
        path="/admin/audit-logs"
        page={page}
        totalPages={result.meta.total_pages}
        extra={filters}
      />
    </AdminShell>
  );
}
