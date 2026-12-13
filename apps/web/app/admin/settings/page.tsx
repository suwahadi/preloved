import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { SettingsForm } from "@/components/admin/settings-form";
import { SiteSettings } from "@/components/admin/site-settings";
import { loadAdminSiteInfo, loadPlatformSettings } from "@/lib/api/admin";
import { adminCopy } from "@/lib/copy/admin";

export const metadata: Metadata = { title: adminCopy.nav.settings };

export default async function AdminSettingsPage() {
  const [settings, site] = await Promise.all([loadPlatformSettings(), loadAdminSiteInfo()]);
  return (
    <AdminShell active="/admin/settings" title={adminCopy.nav.settings}>
      <SiteSettings site={site} />
      <SettingsForm settings={settings} />
    </AdminShell>
  );
}
