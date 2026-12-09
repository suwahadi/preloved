import { formatDateTimeWib, formatRupiah, type OrderStatus, orderStatusLabels } from "@preloved/shared";
import Link from "next/link";
import { LoadMoreList } from "@/components/pagination/load-more-list";
import { ListRowsSkeleton } from "@/components/skeletons/lists";
import { StatusBadge } from "@/components/ui/status-badge";
import type { OrderSummary, OrdersPage } from "@/lib/api/order-types";
import { copy } from "@/lib/copy";
import { orderTone } from "@/lib/status-tones";
import { cn } from "@/lib/utils";

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <StatusBadge tone={orderTone[status]}>{orderStatusLabels[status]}</StatusBadge>;
}

export const orderFilterStatuses: OrderStatus[] = [
  "pending_payment",
  "paid",
  "shipped",
  "completed",
  "cancelled",
];

export function OrderStatusTabs({ basePath, active }: { basePath: string; active: OrderStatus | null }) {
  const tabs: Array<{ status: OrderStatus | null; label: string }> = [
    { status: null, label: copy.orders.all },
    ...orderFilterStatuses.map((status) => ({ status, label: orderStatusLabels[status] })),
  ];
  return (
    <nav aria-label={copy.orders.myOrders} className="flex gap-2 overflow-x-auto pb-1">
      {tabs.map((tab) => (
        <Link
          key={tab.label}
          href={tab.status ? `${basePath}?status=${tab.status}` : basePath}
          aria-current={tab.status === active ? "page" : undefined}
          className={cn(
            "whitespace-nowrap rounded-full border border-border px-3 py-1 text-sm",
            tab.status === active && "border-primary bg-primary text-primary-foreground",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

function OrderRow({ order, basePath }: { order: OrderSummary; basePath: string }) {
  return (
    <Link href={`${basePath}/${order.order_number}`} className="flex gap-3 p-3 hover:bg-muted">
      <div className="size-16 shrink-0 overflow-hidden rounded-md bg-muted">
        {order.product.thumbnail ? (
          <img
            src={order.product.thumbnail.thumb}
            alt=""
            width={64}
            height={64}
            loading="lazy"
            className="size-full object-cover"
          />
        ) : null}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <OrderStatusBadge status={order.status} />
          {order.needs_action ? (
            <span className="text-xs font-medium text-destructive">{copy.orders.needsAction}</span>
          ) : null}
        </div>
        <p className="mt-1 truncate text-sm font-medium">{order.product.title}</p>
        <p className="text-xs text-muted-foreground">
          {order.order_number} · {order.counterpart.name} · {formatDateTimeWib(order.created_at)}
        </p>
      </div>
      <p className="shrink-0 text-sm font-semibold">{formatRupiah(order.total_amount)}</p>
    </Link>
  );
}

export function OrderList({
  page,
  firstPage,
  basePath,
  status,
}: {
  page: OrdersPage;
  firstPage: number;
  basePath: string;
  status: OrderStatus | null;
}) {
  if (page.data.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
        {copy.orders.empty}
      </p>
    );
  }
  return (
    <LoadMoreList
      path={basePath}
      params={status ? { status } : {}}
      items={page.data.map((order) => ({
        id: order.id,
        node: <OrderRow order={order} basePath={basePath} />,
      }))}
      meta={page.meta}
      firstPage={firstPage}
      noun="orders"
      placeholder={<ListRowsSkeleton rows={3} />}
    />
  );
}
