import { formatShortDateTimeWib } from "@preloved/shared";
import type { Metadata } from "next";
import { AdminAction } from "@/components/admin/admin-action";
import { AdminShell, Cell, DataTable, EmptyState, StatusPill } from "@/components/admin/admin-shell";
import { KeywordForm } from "@/components/admin/keyword-form";
import { loadBlockedKeywords } from "@/lib/api/admin";
import { adminCopy } from "@/lib/copy/admin";
import { activeTone } from "@/lib/status-tones";

export const metadata: Metadata = { title: adminCopy.nav.keywords };

export default async function AdminKeywordsPage() {
  const keywords = await loadBlockedKeywords();
  const common = adminCopy.common;
  return (
    <AdminShell active="/admin/keywords" title={adminCopy.nav.keywords}>
      <KeywordForm />
      {keywords.length === 0 ? (
        <EmptyState>{common.empty}</EmptyState>
      ) : (
        <DataTable head={[adminCopy.keywords.keyword, common.status, common.createdAt, common.actions]}>
          {keywords.map((keyword) => (
            <tr key={keyword.id}>
              <Cell className="align-middle font-medium">{keyword.keyword}</Cell>
              <Cell className="align-middle">
                <StatusPill tone={activeTone(keyword.is_active)}>
                  {keyword.is_active ? common.active : common.inactive}
                </StatusPill>
              </Cell>
              <Cell className="whitespace-nowrap align-middle">
                {formatShortDateTimeWib(keyword.created_at)}
              </Cell>
              <Cell className="align-middle">
                <div className="flex flex-wrap gap-2">
                  {keyword.is_active ? (
                    <AdminAction kind="keyword.deactivate" id={keyword.id} label={common.inactive} />
                  ) : (
                    <AdminAction kind="keyword.activate" id={keyword.id} label={common.active} />
                  )}
                  <AdminAction
                    kind="keyword.delete"
                    id={keyword.id}
                    label={common.delete}
                    variant="destructive"
                  />
                </div>
              </Cell>
            </tr>
          ))}
        </DataTable>
      )}
    </AdminShell>
  );
}
