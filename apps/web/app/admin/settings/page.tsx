import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { SettingsForm } from "@/components/admin/settings-form";
import { loadPlatformSettings } from "@/lib/api/admin";
import { adminCopy } from "@/lib/copy/admin";

export const metadata: Metadata = { title: adminCopy.nav.settings };

export default async function AdminSettingsPage() {
  const settings = await loadPlatformSettings();
  return (
    <AdminShell active="/admin/settings" title={adminCopy.nav.settings}>
      <SettingsForm settings={settings} />
    </AdminShell>
  );
}
