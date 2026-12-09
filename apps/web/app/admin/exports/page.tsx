import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { ExportForm } from "@/components/admin/export-form";
import { adminCopy } from "@/lib/copy/admin";

export const metadata: Metadata = { title: adminCopy.nav.exports };

function wibDate(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(date);
}

export default function AdminExportsPage() {
  const today = new Date();
  const monthAgo = new Date(today.getTime() - 29 * 24 * 60 * 60 * 1000);
  return (
    <AdminShell active="/admin/exports" title={adminCopy.nav.exports}>
      <ExportForm defaultFrom={wibDate(monthAgo)} defaultTo={wibDate(today)} />
    </AdminShell>
  );
}
