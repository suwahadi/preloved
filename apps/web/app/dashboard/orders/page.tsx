import type { Metadata } from "next";
import { DashboardShell } from "@/components/account/account-nav";
import { OrderGroupPills, OrderList, OrderSideTabs } from "@/components/orders/order-list";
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
  const { group, page } = parseOrderFilters(await searchParams);
  const orders = await loadOrderWindow("selling", group, page);
  return (
    <DashboardShell active="/dashboard/orders" title={copy.orders.title}>
      <LiveRefresh events={["order.updated"]} />
      <div className="flex flex-col gap-4">
        <OrderSideTabs active="sold" />
        <OrderGroupPills basePath="/dashboard/orders" active={group} />
      </div>
      <OrderList page={orders.page} firstPage={orders.firstPage} basePath="/dashboard/orders" group={group} />
    </DashboardShell>
  );
}
