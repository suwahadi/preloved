import { sizeGroups, slugify } from "@preloved/shared";
import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { MasterDataManager, type MasterField, type MasterItem } from "@/components/admin/master-data-manager";
import { loadAdminSizes } from "@/lib/api/admin";
import { adminCopy } from "@/lib/copy/admin";

export const metadata: Metadata = { title: adminCopy.nav.sizes };

export default async function AdminSizesPage() {
  const sizes = await loadAdminSizes();
  const common = adminCopy.common;
  const groupLabels = adminCopy.labels.sizeGroup;
  const fields: MasterField[] = [
    {
      name: "size_group",
      label: adminCopy.master.sizeGroup,
      type: "select",
      createOnly: true,
      options: sizeGroups.map((group) => ({ value: group, label: groupLabels[group] })),
    },
    { name: "label", label: adminCopy.master.label, type: "text" },
    { name: "slug", label: common.slug, type: "text", hint: common.slugHint },
    { name: "sort_order", label: common.sortOrder, type: "number" },
  ];
  const items: MasterItem[] = sizeGroups.flatMap((group) =>
    sizes
      .filter((size) => size.size_group === group)
      .map((size) => ({
        id: size.id,
        title: `${groupLabels[group]} · ${size.label}`,
        subtitle: size.slug === slugify(size.label) ? "" : size.slug,
        productCount: size.product_count,
        values: { label: size.label, slug: size.slug, sort_order: String(size.sort_order) },
      })),
  );
  return (
    <AdminShell active="/admin/sizes" title={adminCopy.nav.sizes}>
      <MasterDataManager
        kind="sizes"
        fields={fields}
        items={items}
        initial={{ size_group: "clothing", label: "", slug: "", sort_order: "0" }}
      />
    </AdminShell>
  );
}
