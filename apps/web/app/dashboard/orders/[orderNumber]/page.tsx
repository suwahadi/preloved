import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { DashboardShell } from "@/components/account/account-nav";
import { OrderDetailView } from "@/components/orders/order-detail-view";
import { SellerActions } from "@/components/orders/seller-actions";
import { LiveRefresh } from "@/components/realtime/live-refresh";
import { loadOrder } from "@/lib/api/orders";
import { copy } from "@/lib/copy";

export const metadata: Metadata = {
  title: copy.orders.incoming,
  robots: { index: false, follow: false },
};

type Params = Promise<{ orderNumber: string }>;

export default async function SellerOrderPage({ params }: { params: Params }) {
  const { orderNumber } = await params;
  const order = await loadOrder(orderNumber);
  if (!order) notFound();
  if (order.role === "buying") redirect(`/account/orders/${order.order_number}`);
  return (
    <DashboardShell active="/dashboard/orders" title={order.product.title}>
      <LiveRefresh events={["order.updated"]} />
      <OrderDetailView order={order} actions={<SellerActions order={order} />} />
    </DashboardShell>
  );
}
