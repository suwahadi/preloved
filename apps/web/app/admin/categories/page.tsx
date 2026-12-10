import { sizeGroups } from "@preloved/shared";
import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { MasterDataManager, type MasterField, type MasterItem } from "@/components/admin/master-data-manager";
import { loadAdminCategories } from "@/lib/api/admin";
import { adminCopy } from "@/lib/copy/admin";

export const metadata: Metadata = { title: adminCopy.nav.categories };

export default async function AdminCategoriesPage() {
  const categories = await loadAdminCategories();
  const common = adminCopy.common;
  const master = adminCopy.master;
  const roots = categories.filter((category) => category.parent_id === null);
  const fields: MasterField[] = [
    {
      name: "parent_id",
      label: master.parent,
      type: "select",
      createOnly: true,
      options: [
        { value: "", label: master.root },
        ...roots.map((root) => ({ value: root.id, label: root.name })),
      ],
    },
    { name: "name", label: common.name, type: "text" },
    { name: "slug", label: common.slug, type: "text", hint: common.slugHint },
    {
      name: "size_group",
      label: master.sizeGroup,
      type: "select",
      options: [
        { value: "", label: master.sizeGroupNone },
        ...sizeGroups.map((group) => ({ value: group, label: adminCopy.labels.sizeGroup[group] })),
      ],
    },
    { name: "sort_order", label: common.sortOrder, type: "number" },
    { name: "is_active", label: master.isActive, type: "checkbox" },
  ];
  const items: MasterItem[] = roots
    .flatMap((root) => [root, ...categories.filter((child) => child.parent_id === root.id)])
    .map((category) => {
      const parent = roots.find((root) => root.id === category.parent_id);
      return {
        id: category.id,
        title: parent ? `${parent.name} › ${category.name}` : category.name,
        subtitle: [
          category.slug,
          category.size_group ? adminCopy.labels.sizeGroup[category.size_group] : null,
          category.is_active ? common.active : common.inactive,
        ]
          .filter(Boolean)
          .join(" · "),
        productCount: category.product_count,
        values: {
          name: category.name,
          slug: category.slug,
          size_group: category.size_group ?? "",
          sort_order: String(category.sort_order),
          is_active: category.is_active,
        },
        ...(parent ? { nested: true } : { image: { url: category.image_url } }),
      };
    });
  return (
    <AdminShell active="/admin/categories" title={adminCopy.nav.categories}>
      <MasterDataManager
        kind="categories"
        fields={fields}
        items={items}
        initial={{ parent_id: "", name: "", slug: "", size_group: "", sort_order: "0", is_active: true }}
      />
    </AdminShell>
  );
}
