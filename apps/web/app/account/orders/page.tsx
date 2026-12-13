import type { Metadata } from "next";
import { AccountShell } from "@/components/account/account-nav";
import { OrderGroupPills, OrderList, OrderSideTabs } from "@/components/orders/order-list";
import { LiveRefresh } from "@/components/realtime/live-refresh";
import { loadOrderWindow } from "@/lib/api/orders";
import { copy } from "@/lib/copy";
import { parseOrderFilters } from "@/lib/order-filters";
import type { SearchParams } from "@/lib/search-params";

export const metadata: Metadata = {
  title: copy.orders.myOrders,
  robots: { index: false, follow: false },
};

export default async function MyOrdersPage({ searchParams }: { searchParams: SearchParams }) {
  const { group, page } = parseOrderFilters(await searchParams);
  const orders = await loadOrderWindow("buying", group, page);
  return (
    <AccountShell active="/account/orders" title={copy.orders.title}>
      <LiveRefresh events={["order.updated"]} />
      <div className="flex flex-col gap-4">
        <OrderSideTabs active="bought" />
        <OrderGroupPills basePath="/account/orders" active={group} />
      </div>
      <OrderList page={orders.page} firstPage={orders.firstPage} basePath="/account/orders" group={group} />
    </AccountShell>
  );
}
