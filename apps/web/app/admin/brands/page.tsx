import { brandStatuses, formatShortDateTimeWib } from "@preloved/shared";
import type { Metadata } from "next";
import { AdminAction } from "@/components/admin/admin-action";
import {
  AdminPagination,
  AdminShell,
  Cell,
  DataTable,
  EmptyState,
  FilterLinks,
  SearchForm,
  StatusPill,
} from "@/components/admin/admin-shell";
import { BrandMergeForm } from "@/components/admin/brand-merge-form";
import { ALL_FILTER, adminQuery, type SearchParams } from "@/lib/admin-query";
import { loadAdminBrands } from "@/lib/api/admin";
import { adminCopy } from "@/lib/copy/admin";
import { brandTone } from "@/lib/status-tones";

export const metadata: Metadata = { title: adminCopy.nav.brands };

export default async function AdminBrandsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { query, page, values, extra } = adminQuery(await searchParams, { status: brandStatuses }, ["q"], {
    status: "pending",
  });
  const [result, active] = await Promise.all([
    loadAdminBrands(query),
    loadAdminBrands({ status: "active", limit: "100" }),
  ]);
  const targets = active.data.map((brand) => ({ id: brand.id, name: brand.name }));
  const labels = adminCopy.labels;
  const copy = adminCopy.brands;
  return (
    <AdminShell active="/admin/brands" title={adminCopy.nav.brands}>
      <SearchForm
        path="/admin/brands"
        value={values.q ?? null}
        placeholder={adminCopy.common.searchPlaceholder}
        hidden={values.status ? { status: values.status } : {}}
      />
      <FilterLinks
        path="/admin/brands"
        param="status"
        active={values.status ?? null}
        extra={values.q ? { q: values.q } : {}}
        options={[
          { value: ALL_FILTER, label: adminCopy.common.all },
          ...brandStatuses.map((status) => ({ value: status, label: labels.brandStatus[status] })),
        ]}
      />
      {result.data.length === 0 ? (
        <EmptyState>{adminCopy.common.empty}</EmptyState>
      ) : (
        <DataTable
          head={[
            adminCopy.common.name,
            adminCopy.common.products,
            adminCopy.common.status,
            adminCopy.common.actions,
          ]}
        >
          {result.data.map((brand) => (
            <tr key={brand.id}>
              <Cell>
                <span className="font-medium">{brand.name}</span>
                <span className="block text-xs text-muted-foreground">
                  {brand.slug} · {formatShortDateTimeWib(brand.created_at)}
                </span>
              </Cell>
              <Cell>{brand.product_count}</Cell>
              <Cell>
                <StatusPill tone={brandTone[brand.status]}>{labels.brandStatus[brand.status]}</StatusPill>
                {brand.merged_into ? (
                  <span className="block text-xs text-muted-foreground">
                    {copy.mergedInto(brand.merged_into.name)}
                  </span>
                ) : null}
              </Cell>
              <Cell className="max-sm:grid-cols-1 max-sm:gap-y-1.5">
                {brand.status === "merged" ? null : (
                  <div className="flex flex-wrap items-start gap-2 max-sm:flex-col max-sm:items-stretch">
                    {brand.status === "pending" ? (
                      <AdminAction
                        kind="brand.approve"
                        id={brand.id}
                        label={copy.approve}
                        variant="default"
                      />
                    ) : null}
                    <BrandMergeForm brandId={brand.id} targets={targets} />
                  </div>
                )}
              </Cell>
            </tr>
          ))}
        </DataTable>
      )}
      <AdminPagination path="/admin/brands" page={page} totalPages={result.meta.total_pages} extra={extra} />
    </AdminShell>
  );
}
