import { formatShortDateTimeWib } from "@preloved/shared";
import type { Metadata } from "next";
import { AdminShell, Cell, DataTable, EmptyState, Section, StatusPill } from "@/components/admin/admin-shell";
import { LegalForm, PublicLegalLink } from "@/components/admin/legal-form";
import { loadLegalDocuments } from "@/lib/api/admin";
import { adminCopy } from "@/lib/copy/admin";
import type { LegalType } from "@/lib/legal";

export const metadata: Metadata = { title: adminCopy.nav.legal };

export default async function AdminLegalPage() {
  const documents = await loadLegalDocuments();
  const copy = adminCopy.legal;
  const latest = (type: LegalType) =>
    documents.filter((document) => document.type === type).sort((a, b) => b.version - a.version)[0];
  const latestByType = {
    terms: latest("terms"),
    privacy: latest("privacy"),
    prohibited_items: latest("prohibited_items"),
  };
  const current = {
    terms: latestByType.terms?.content_md ?? "",
    privacy: latestByType.privacy?.content_md ?? "",
    prohibited_items: latestByType.prohibited_items?.content_md ?? "",
  };
  const published = {
    terms: Boolean(latestByType.terms),
    privacy: Boolean(latestByType.privacy),
    prohibited_items: Boolean(latestByType.prohibited_items),
  };
  const history = [...documents].sort((a, b) => b.published_at.localeCompare(a.published_at));
  return (
    <AdminShell active="/admin/legal" title={adminCopy.nav.legal}>
      <LegalForm current={current} published={published} />
      <Section title={copy.history}>
        {history.length === 0 ? (
          <EmptyState>{adminCopy.common.empty}</EmptyState>
        ) : (
          <DataTable head={[copy.type, copy.versionLabel, copy.publishedAt, copy.publicPage]}>
            {history.map((document) => {
              const isCurrent = latestByType[document.type]?.id === document.id;
              return (
                <tr key={document.id}>
                  <Cell>{adminCopy.labels.legalType[document.type]}</Cell>
                  <Cell>
                    <span className="flex flex-wrap items-center gap-2">
                      {copy.version(document.version)}
                      {isCurrent ? <StatusPill tone="success">{copy.current}</StatusPill> : null}
                    </span>
                  </Cell>
                  <Cell className="whitespace-nowrap">{formatShortDateTimeWib(document.published_at)}</Cell>
                  <Cell className="py-1">
                    {isCurrent ? (
                      <PublicLegalLink type={document.type} className="max-sm:-my-1.5 max-sm:-ml-2" />
                    ) : null}
                  </Cell>
                </tr>
              );
            })}
          </DataTable>
        )}
      </Section>
    </AdminShell>
  );
}
