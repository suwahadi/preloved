import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { MasterDataManager, type MasterField, type MasterItem } from "@/components/admin/master-data-manager";
import { loadAdminColors } from "@/lib/api/admin";
import { adminCopy } from "@/lib/copy/admin";

export const metadata: Metadata = { title: adminCopy.nav.colors };

export default async function AdminColorsPage() {
  const colors = await loadAdminColors();
  const common = adminCopy.common;
  const fields: MasterField[] = [
    { name: "name", label: common.name, type: "text" },
    { name: "slug", label: common.slug, type: "text", hint: common.slugHint },
    { name: "hex", label: adminCopy.master.hex, type: "color" },
    { name: "sort_order", label: common.sortOrder, type: "number" },
  ];
  const items: MasterItem[] = colors.map((color) => ({
    id: color.id,
    title: color.name,
    subtitle: `${color.slug} · ${color.hex}`,
    productCount: color.product_count,
    swatch: color.hex,
    values: { name: color.name, slug: color.slug, hex: color.hex, sort_order: String(color.sort_order) },
  }));
  return (
    <AdminShell active="/admin/colors" title={adminCopy.nav.colors}>
      <MasterDataManager
        kind="colors"
        fields={fields}
        items={items}
        initial={{ name: "", slug: "", hex: "#", sort_order: "0" }}
      />
    </AdminShell>
  );
}
