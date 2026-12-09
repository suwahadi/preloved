import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AccountShell } from "@/components/account/account-nav";
import { BuyerActions } from "@/components/orders/buyer-actions";
import { OrderDetailView } from "@/components/orders/order-detail-view";
import { LiveRefresh } from "@/components/realtime/live-refresh";
import { loadOrder } from "@/lib/api/orders";
import { copy } from "@/lib/copy";

export const metadata: Metadata = {
  title: copy.orders.myOrders,
  robots: { index: false, follow: false },
};

type Params = Promise<{ orderNumber: string }>;

export default async function BuyerOrderPage({ params }: { params: Params }) {
  const { orderNumber } = await params;
  const order = await loadOrder(orderNumber);
  if (!order) notFound();
  if (order.role === "selling") redirect(`/dashboard/orders/${order.order_number}`);
  return (
    <AccountShell active="/account/orders" title={order.product.title} wide>
      <LiveRefresh events={["order.updated"]} />
      <OrderDetailView order={order} actions={<BuyerActions order={order} />} />
    </AccountShell>
  );
}
