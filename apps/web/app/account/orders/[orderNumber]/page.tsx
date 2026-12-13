import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { OrderView } from "@/components/orders/order-view";
import { LiveRefresh } from "@/components/realtime/live-refresh";
import { loadSiteInfo } from "@/lib/api/catalog";
import { loadOrder } from "@/lib/api/orders";
import { copy } from "@/lib/copy";

export const metadata: Metadata = {
  title: copy.orders.detailTitle,
  robots: { index: false, follow: false },
};

type Params = Promise<{ orderNumber: string }>;

export default async function BuyerOrderPage({ params }: { params: Params }) {
  const { orderNumber } = await params;
  const [order, site] = await Promise.all([loadOrder(orderNumber), loadSiteInfo()]);
  if (!order) notFound();
  if (order.role === "selling") redirect(`/dashboard/orders/${order.order_number}`);
  return (
    <>
      <LiveRefresh events={["order.updated"]} />
      <OrderView order={order} support={{ whatsapp: site.support_whatsapp, email: site.support_email }} />
    </>
  );
}
