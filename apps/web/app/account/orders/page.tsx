import type { Metadata } from "next";
import { AccountShell } from "@/components/account/account-nav";
import { OrderList, OrderStatusTabs } from "@/components/orders/order-list";
import { LiveRefresh } from "@/components/realtime/live-refresh";
import { loadOrders } from "@/lib/api/orders";
import { copy } from "@/lib/copy";
import { parseOrderFilters } from "@/lib/order-filters";
import type { SearchParams } from "@/lib/search-params";

export const metadata: Metadata = {
  title: copy.orders.myOrders,
  robots: { index: false, follow: false },
};

export default async function MyOrdersPage({ searchParams }: { searchParams: SearchParams }) {
  const { status, page } = parseOrderFilters(await searchParams);
  const orders = await loadOrders("buying", status, page);
  return (
    <AccountShell active="/account/orders" title={copy.orders.myOrders} wide>
      <LiveRefresh events={["order.updated"]} />
      <OrderStatusTabs basePath="/account/orders" active={status} />
      <OrderList page={orders} basePath="/account/orders" status={status} />
    </AccountShell>
  );
}
