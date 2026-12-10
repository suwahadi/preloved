import { formatRupiah, formatShortDateTimeWib, productStatuses, productStatusLabels } from "@preloved/shared";
import type { Metadata } from "next";
import Link from "next/link";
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
import { adminQuery, type SearchParams } from "@/lib/admin-query";
import { loadAdminProducts } from "@/lib/api/admin";
import { adminCopy } from "@/lib/copy/admin";
import { productTone } from "@/lib/status-tones";

export const metadata: Metadata = { title: adminCopy.nav.products };

const takedownStatuses = new Set(["draft", "pending_review", "active", "archived"]);

export default async function AdminProductsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const raw = await searchParams;
  const { query, page, values, extra } = adminQuery(
    { status: "pending_review", ...raw },
    { status: productStatuses },
    ["q"],
  );
  const result = await loadAdminProducts(query);
  const copy = adminCopy.products;
  return (
    <AdminShell active="/admin/products" title={adminCopy.nav.products}>
      <SearchForm
        path="/admin/products"
        value={values.q ?? null}
        placeholder={copy.searchHint}
        hidden={values.status ? { status: values.status } : {}}
      />
      <FilterLinks
        path="/admin/products"
        param="status"
        selectLabel={adminCopy.common.status}
        active={values.status ?? null}
        extra={values.q ? { q: values.q } : {}}
        options={productStatuses.map((status) => ({ value: status, label: productStatusLabels[status] }))}
      />
      {result.data.length === 0 ? (
        <EmptyState>{adminCopy.common.empty}</EmptyState>
      ) : (
        <DataTable
          head={[
            adminCopy.orders.product,
            adminCopy.orders.seller,
            adminCopy.common.status,
            adminCopy.common.actions,
          ]}
        >
          {result.data.map((product) => (
            <tr key={product.id}>
              <Cell>
                <div className="flex gap-3">
                  <div className="size-14 shrink-0 overflow-hidden rounded bg-muted">
                    {product.thumbnail ? (
                      <img
                        src={product.thumbnail.thumb}
                        alt=""
                        width={56}
                        height={56}
                        className="size-full object-cover"
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0">
                    <Link
                      href={`/products/${product.slug}`}
                      target="_blank"
                      className="font-medium hover:underline"
                    >
                      {product.title}
                    </Link>
                    <span className="block text-xs text-muted-foreground">
                      {formatRupiah(product.price)} · {formatShortDateTimeWib(product.updated_at)}
                    </span>
                    {product.moderation_reason ? (
                      <span className="block text-xs text-muted-foreground">
                        {copy.moderationReason}: {product.moderation_reason}
                      </span>
                    ) : null}
                  </div>
                </div>
              </Cell>
              <Cell>
                <Link href={`/admin/users/${product.seller.id}`} className="hover:underline">
                  {product.seller.name}
                </Link>
              </Cell>
              <Cell>
                <StatusPill tone={productTone[product.status]}>
                  {productStatusLabels[product.status]}
                </StatusPill>
              </Cell>
              <Cell className="max-sm:grid-cols-1 max-sm:before:hidden">
                <div className="flex flex-wrap gap-2">
                  {product.status === "pending_review" ? (
                    <AdminAction
                      kind="product.approve"
                      id={product.id}
                      label={copy.approve}
                      variant="default"
                    />
                  ) : null}
                  {takedownStatuses.has(product.status) ? (
                    <AdminAction
                      kind="product.reject"
                      id={product.id}
                      label={copy.reject}
                      variant="destructive"
                    />
                  ) : null}
                </div>
              </Cell>
            </tr>
          ))}
        </DataTable>
      )}
      <AdminPagination
        path="/admin/products"
        page={page}
        totalPages={result.meta.total_pages}
        extra={extra}
      />
    </AdminShell>
  );
}
