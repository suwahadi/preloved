import {
  adminOrderStatusLabels,
  formatRupiah,
  formatShortDateTimeWib,
  orderStatuses,
} from "@preloved/shared";
import type { Metadata } from "next";
import Link from "next/link";
import {
  AdminPagination,
  AdminShell,
  Cell,
  DataTable,
  EmptyState,
  FilterLinks,
  MobileCard,
  MobileCards,
  SearchForm,
  StatusPill,
} from "@/components/admin/admin-shell";
import { adminQuery, type SearchParams } from "@/lib/admin-query";
import { loadAdminOrders } from "@/lib/api/admin";
import { adminCopy } from "@/lib/copy/admin";
import { disputeTone, orderTone } from "@/lib/status-tones";

export const metadata: Metadata = { title: adminCopy.nav.orders };

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { query, page, values, extra } = adminQuery(await searchParams, { status: orderStatuses }, ["q"]);
  const result = await loadAdminOrders(query);
  const copy = adminCopy.orders;
  const searchExtra: Record<string, string> = values.q ? { q: values.q } : {};
  return (
    <AdminShell active="/admin/orders" title={adminCopy.nav.orders}>
      <SearchForm
        path="/admin/orders"
        value={values.q ?? null}
        placeholder={copy.searchHint}
        hidden={values.status ? { status: values.status } : {}}
      />
      <FilterLinks
        path="/admin/orders"
        param="status"
        selectLabel={adminCopy.common.status}
        active={values.status ?? null}
        extra={searchExtra}
        options={[
          { value: null, label: adminCopy.common.all },
          ...orderStatuses.map((status) => ({ value: status, label: adminOrderStatusLabels[status] })),
        ]}
      />
      <p className="text-sm text-muted-foreground">{adminCopy.common.total(result.meta.total)}</p>
      {result.data.length === 0 ? (
        <EmptyState>{adminCopy.common.empty}</EmptyState>
      ) : (
        <>
          <MobileCards>
            {result.data.map((order) => (
              <MobileCard
                key={order.id}
                href={`/admin/orders/${order.order_number}`}
                title={<span className="font-mono">{order.order_number}</span>}
                badges={
                  <>
                    <StatusPill tone={orderTone[order.status]}>{order.status_label}</StatusPill>
                    {order.dispute_status ? (
                      <StatusPill tone={disputeTone[order.dispute_status]}>
                        {adminCopy.nav.disputes}
                      </StatusPill>
                    ) : null}
                  </>
                }
              >
                <span className="break-words">{order.product.title}</span>
                <span className="flex items-baseline justify-between gap-3 text-xs text-muted-foreground">
                  <span className="min-w-0 break-words">
                    {order.buyer.name} → {order.seller.name}
                  </span>
                  <span className="shrink-0 text-sm font-medium text-foreground">
                    {formatRupiah(order.total_amount)}
                  </span>
                </span>
                <span className="text-xs text-muted-foreground">
                  {formatShortDateTimeWib(order.created_at)}
                </span>
              </MobileCard>
            ))}
          </MobileCards>
          <DataTable
            className="max-sm:hidden"
            head={[copy.order, copy.product, copy.buyer, copy.seller, copy.total, adminCopy.common.status]}
          >
            {result.data.map((order) => (
              <tr key={order.id}>
                <Cell>
                  <Link
                    href={`/admin/orders/${order.order_number}`}
                    className="whitespace-nowrap font-mono font-medium hover:underline"
                  >
                    {order.order_number}
                  </Link>
                  <span className="block whitespace-nowrap text-xs text-muted-foreground">
                    {formatShortDateTimeWib(order.created_at)}
                  </span>
                </Cell>
                <Cell className="min-w-48">{order.product.title}</Cell>
                <Cell>
                  {order.buyer.name}
                  <span className="block text-xs text-muted-foreground">{order.buyer.email}</span>
                </Cell>
                <Cell>
                  {order.seller.name}
                  <span className="block text-xs text-muted-foreground">{order.seller.email}</span>
                </Cell>
                <Cell className="whitespace-nowrap">{formatRupiah(order.total_amount)}</Cell>
                <Cell>
                  <StatusPill tone={orderTone[order.status]}>{order.status_label}</StatusPill>
                  {order.dispute_status ? (
                    <span className="mt-1 block">
                      <StatusPill tone={disputeTone[order.dispute_status]}>
                        {adminCopy.nav.disputes}
                      </StatusPill>
                    </span>
                  ) : null}
                </Cell>
              </tr>
            ))}
          </DataTable>
        </>
      )}
      <AdminPagination path="/admin/orders" page={page} totalPages={result.meta.total_pages} extra={extra} />
    </AdminShell>
  );
}
