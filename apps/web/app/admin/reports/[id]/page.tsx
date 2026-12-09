import { formatDateTimeWib, reportReasonLabels } from "@preloved/shared";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminAction } from "@/components/admin/admin-action";
import { AdminShell, DefinitionList, Section, StatusPill } from "@/components/admin/admin-shell";
import { loadAdminReport } from "@/lib/api/admin";
import { adminCopy } from "@/lib/copy/admin";
import { reportTone } from "@/lib/status-tones";

export const metadata: Metadata = { title: adminCopy.nav.reports };

export default async function AdminReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const report = await loadAdminReport(id);
  if (!report) notFound();
  const copy = adminCopy.reports;
  const labels = adminCopy.labels;
  return (
    <AdminShell
      active="/admin/reports"
      title={`${adminCopy.nav.reports} · ${labels.reportTarget[report.target_type]}`}
    >
      <div>
        <StatusPill tone={reportTone[report.status]}>{labels.reportStatus[report.status]}</StatusPill>
      </div>
      <DefinitionList
        items={[
          {
            label: copy.target,
            value: `${labels.reportTarget[report.target_type]}: ${report.target_label ?? report.target_id}`,
          },
          { label: copy.reason, value: reportReasonLabels[report.reason] },
          { label: copy.note, value: report.note ?? adminCopy.common.none },
          { label: copy.reporter, value: `${report.reporter.name} · ${report.reporter.email}` },
          { label: adminCopy.common.createdAt, value: formatDateTimeWib(report.created_at) },
          ...(report.handled_at
            ? [
                { label: copy.handled, value: formatDateTimeWib(report.handled_at) },
                { label: copy.actionNote, value: report.action_note ?? adminCopy.common.none },
              ]
            : []),
        ]}
      />
      <Section title={copy.context}>
        <pre className="max-h-96 overflow-auto rounded-lg bg-muted p-3 text-xs">
          {JSON.stringify(report.context, null, 2)}
        </pre>
      </Section>
      {report.status === "open" ? (
        <div className="flex flex-wrap items-start gap-3">
          <AdminAction kind="report.actioned" id={report.id} label={copy.actioned} variant="default" />
          <AdminAction kind="report.dismissed" id={report.id} label={copy.dismissed} />
        </div>
      ) : null}
    </AdminShell>
  );
}
