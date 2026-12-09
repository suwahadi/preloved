import { formatDateTimeWib, formatRupiah, type OrderStatus, orderStatusLabels } from "@preloved/shared";
import Link from "next/link";
import { Pagination } from "@/components/catalog/pagination";
import type { OrderSummary, OrdersPage } from "@/lib/api/order-types";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";

const tone: Record<OrderStatus, string> = {
  pending_payment: "bg-warning text-warning-foreground",
  paid: "bg-primary/10 text-primary",
  shipped: "bg-primary/10 text-primary",
  disputed: "bg-destructive/10 text-destructive",
  completed: "bg-success text-success-foreground",
  expired: "bg-muted text-muted-foreground",
  cancelled: "bg-muted text-muted-foreground",
  late_paid: "bg-muted text-muted-foreground",
  refunded: "bg-muted text-muted-foreground",
  partially_refunded: "bg-muted text-muted-foreground",
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return (
    <span className={cn("inline-block rounded-full px-2 py-0.5 text-xs font-medium", tone[status])}>
      {orderStatusLabels[status]}
    </span>
  );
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
    <li>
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
    </li>
  );
}

export function OrderList({
  page,
  basePath,
  status,
}: {
  page: OrdersPage;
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
    <>
      <ul className="divide-y divide-border rounded-lg border border-border">
        {page.data.map((order) => (
          <OrderRow key={order.id} order={order} basePath={basePath} />
        ))}
      </ul>
      <Pagination
        path={basePath}
        query={{}}
        page={page.meta.page}
        totalPages={page.meta.total_pages}
        extraParams={status ? { status } : {}}
      />
    </>
  );
}
