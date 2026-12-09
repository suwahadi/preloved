import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { MasterDataManager, type MasterField, type MasterItem } from "@/components/admin/master-data-manager";
import { loadAdminStyles } from "@/lib/api/admin";
import { adminCopy } from "@/lib/copy/admin";

export const metadata: Metadata = { title: adminCopy.nav.styles };

export default async function AdminStylesPage() {
  const styles = await loadAdminStyles();
  const common = adminCopy.common;
  const fields: MasterField[] = [
    { name: "name", label: common.name, type: "text" },
    { name: "slug", label: common.slug, type: "text", hint: common.slugHint },
    { name: "sort_order", label: common.sortOrder, type: "number" },
    { name: "is_active", label: adminCopy.master.isActive, type: "checkbox" },
  ];
  const items: MasterItem[] = styles.map((style) => ({
    id: style.id,
    title: style.name,
    subtitle: `${style.slug} · ${style.is_active ? common.active : common.inactive}`,
    productCount: style.product_count,
    values: {
      name: style.name,
      slug: style.slug,
      sort_order: String(style.sort_order),
      is_active: style.is_active,
    },
  }));
  return (
    <AdminShell active="/admin/styles" title={adminCopy.nav.styles}>
      <MasterDataManager
        kind="styles"
        fields={fields}
        items={items}
        initial={{ name: "", slug: "", sort_order: "0", is_active: true }}
      />
    </AdminShell>
  );
}
