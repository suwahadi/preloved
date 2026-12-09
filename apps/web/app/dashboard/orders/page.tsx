import type { Metadata } from "next";
import { DashboardShell } from "@/components/account/account-nav";
import { OrderList, OrderStatusTabs } from "@/components/orders/order-list";
import { LiveRefresh } from "@/components/realtime/live-refresh";
import { loadOrderWindow } from "@/lib/api/orders";
import { copy } from "@/lib/copy";
import { parseOrderFilters } from "@/lib/order-filters";
import type { SearchParams } from "@/lib/search-params";

export const metadata: Metadata = {
  title: copy.orders.incoming,
  robots: { index: false, follow: false },
};

export default async function IncomingOrdersPage({ searchParams }: { searchParams: SearchParams }) {
  const { status, page } = parseOrderFilters(await searchParams);
  const orders = await loadOrderWindow("selling", status, page);
  return (
    <DashboardShell active="/dashboard/orders" title={copy.orders.incoming}>
      <LiveRefresh events={["order.updated"]} />
      <OrderStatusTabs basePath="/dashboard/orders" active={status} />
      <OrderList
        page={orders.page}
        firstPage={orders.firstPage}
        basePath="/dashboard/orders"
        status={status}
      />
    </DashboardShell>
  );
}
