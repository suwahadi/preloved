import {
  formatRupiah,
  formatShortDateTimeWib,
  type OrderStatus,
  type OrderStatusGroup,
  orderStatusGroups,
  orderStatusLabels,
} from "@preloved/shared";
import { Check, Clock, type LucideIcon, Package, RotateCcw, ShieldAlert, Truck, X } from "lucide-react";
import Link from "next/link";
import { LoadMoreList } from "@/components/pagination/load-more-list";
import { ListRowsSkeleton } from "@/components/skeletons/lists";
import { filterPillClass, filterRowClass } from "@/components/ui/filter-pills";
import { StatusBadge } from "@/components/ui/status-badge";
import type { OrderSummary, OrdersPage } from "@/lib/api/order-types";
import { copy } from "@/lib/copy";
import { orderTone, type StatusTone } from "@/lib/status-tones";
import { cn } from "@/lib/utils";

export type OrderSide = "bought" | "sold";

export const orderSidePaths: Record<OrderSide, string> = {
  bought: "/account/orders",
  sold: "/dashboard/orders",
};

export function OrderStatusBadge({
  status,
  labels = orderStatusLabels,
}: {
  status: OrderStatus;
  labels?: Record<OrderStatus, string>;
}) {
  return <StatusBadge tone={orderTone[status]}>{labels[status]}</StatusBadge>;
}

export function OrderSideTabs({ active }: { active: OrderSide }) {
  const sides: OrderSide[] = ["bought", "sold"];
  return (
    <nav aria-label={copy.orders.sidesLabel} className="grid grid-cols-2 border-b border-border">
      {sides.map((side) => (
        <Link
          key={side}
          href={orderSidePaths[side]}
          aria-current={side === active ? "page" : undefined}
          className={cn(
            "-mb-px border-b-2 px-3 py-2.5 text-center text-sm font-medium transition-colors",
            side === active
              ? "border-primary text-primary"
              : "border-transparent text-muted-foreground hover:text-foreground",
          )}
        >
          {copy.orders.sides[side]}
        </Link>
      ))}
    </nav>
  );
}

export function OrderGroupPills({ basePath, active }: { basePath: string; active: OrderStatusGroup | null }) {
  const pills: Array<{ group: OrderStatusGroup | null; label: string }> = [
    { group: null, label: copy.orders.all },
    ...orderStatusGroups.map((group) => ({ group, label: copy.orders.groups[group] })),
  ];
  return (
    <nav aria-label={copy.orders.statusFilter} className={filterRowClass}>
      {pills.map((pill) => (
        <Link
          key={pill.label}
          href={pill.group ? `${basePath}?group=${pill.group}` : basePath}
          aria-current={pill.group === active ? "page" : undefined}
          className={filterPillClass(pill.group === active)}
        >
          {pill.label}
        </Link>
      ))}
    </nav>
  );
}

const statusIcons: Record<OrderStatus, LucideIcon> = {
  pending_payment: Clock,
  paid: Package,
  shipped: Truck,
  disputed: ShieldAlert,
  completed: Check,
  cancelled: X,
  expired: X,
  late_paid: X,
  refunded: RotateCcw,
  partially_refunded: RotateCcw,
};

const toneMark: Record<StatusTone, string> = {
  warning: "bg-dot-warning",
  info: "bg-dot-info",
  success: "bg-dot-success",
  danger: "bg-dot-danger",
  neutral: "bg-dot-neutral",
};

function OrderThumb({ order }: { order: OrderSummary }) {
  const Icon = statusIcons[order.status];
  return (
    <div className="relative size-[72px] shrink-0">
      <div className="size-full overflow-hidden rounded-lg bg-muted">
        {order.product.thumbnail ? (
          <img
            src={order.product.thumbnail.thumb}
            alt=""
            width={72}
            height={72}
            loading="lazy"
            className="size-full object-cover"
          />
        ) : null}
      </div>
      <span
        aria-hidden="true"
        className={cn(
          "absolute -right-1.5 -bottom-1.5 flex size-6 items-center justify-center rounded-full text-white ring-2 ring-background",
          toneMark[orderTone[order.status]],
        )}
      >
        <Icon className="size-3.5" strokeWidth={2.75} />
      </span>
    </div>
  );
}

function OrderRow({ order, basePath }: { order: OrderSummary; basePath: string }) {
  return (
    <Link href={`${basePath}/${order.order_number}`} className="flex gap-4 p-4 hover:bg-muted">
      <OrderThumb order={order} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="line-clamp-2 text-sm font-medium">{order.product.title}</p>
        <p className="text-sm font-semibold">{formatRupiah(order.total_amount)}</p>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <OrderStatusBadge status={order.status} />
          {order.needs_action ? (
            <span className="text-xs font-medium text-destructive">{copy.orders.needsAction}</span>
          ) : null}
        </div>
        <p className="truncate text-xs text-muted-foreground">
          <time dateTime={order.created_at}>{formatShortDateTimeWib(order.created_at)}</time>
          {" · "}
          {order.counterpart.name}
        </p>
        <p className="font-mono text-[11px] text-muted-foreground">{order.order_number}</p>
      </div>
    </Link>
  );
}

export function OrderList({
  page,
  firstPage,
  basePath,
  group,
}: {
  page: OrdersPage;
  firstPage: number;
  basePath: string;
  group: OrderStatusGroup | null;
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
      params={group ? { group } : {}}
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
