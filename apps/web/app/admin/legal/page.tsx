import { formatShortDateTimeWib, type legalDocumentTypes } from "@preloved/shared";
import type { Metadata } from "next";
import { AdminShell, Cell, DataTable, Section } from "@/components/admin/admin-shell";
import { LegalForm } from "@/components/admin/legal-form";
import { loadLegalDocuments } from "@/lib/api/admin";
import { adminCopy } from "@/lib/copy/admin";

export const metadata: Metadata = { title: adminCopy.nav.legal };

export default async function AdminLegalPage() {
  const documents = await loadLegalDocuments();
  const copy = adminCopy.legal;
  const latest = (type: (typeof legalDocumentTypes)[number]) =>
    documents.filter((document) => document.type === type).sort((a, b) => b.version - a.version)[0];
  const current = {
    terms: latest("terms")?.content_md ?? "",
    privacy: latest("privacy")?.content_md ?? "",
    prohibited_items: latest("prohibited_items")?.content_md ?? "",
  };
  const history = [...documents].sort((a, b) => b.published_at.localeCompare(a.published_at));
  return (
    <AdminShell active="/admin/legal" title={adminCopy.nav.legal}>
      <LegalForm current={current} />
      <Section title={copy.history}>
        <DataTable head={[copy.type, copy.versionLabel, copy.publishedAt]}>
          {history.map((document) => (
            <tr key={document.id}>
              <Cell>{adminCopy.labels.legalType[document.type]}</Cell>
              <Cell>{copy.version(document.version)}</Cell>
              <Cell className="whitespace-nowrap">{formatShortDateTimeWib(document.published_at)}</Cell>
            </tr>
          ))}
        </DataTable>
      </Section>
    </AdminShell>
  );
}
