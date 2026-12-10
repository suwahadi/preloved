import { formatCompactDateTimeWib } from "@preloved/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { FocusPage } from "@/components/layout/focus-page";
import { StatusIllustration } from "@/components/orders/status-illustration";
import { LiveRefresh } from "@/components/realtime/live-refresh";
import { buttonVariants } from "@/components/ui/button";
import { loadOrder } from "@/lib/api/orders";
import { copy } from "@/lib/copy";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { noBreak } from "@/lib/utils";

export const metadata: Metadata = {
  title: copy.checkoutResult.paidTitle,
  robots: { index: false, follow: false },
};

const ORDER_NUMBER = /^ORD-\d{6}-[A-Z2-7]{6}$/;
const PAID_STATUSES = new Set(["paid", "shipped", "disputed", "completed", "refunded", "partially_refunded"]);

export default async function CheckoutSuccessPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const orderNumber = firstParam(params.order) ?? "";
  if (!ORDER_NUMBER.test(orderNumber)) notFound();
  const order = await loadOrder(orderNumber);
  if (!order) notFound();
  const detailPath = `/account/orders/${order.order_number}`;
  if (order.role === "selling") redirect(`/dashboard/orders/${order.order_number}`);
  const paid = PAID_STATUSES.has(order.status);
  if (!paid && order.status !== "pending_payment") redirect(detailPath);
  const text = copy.checkoutResult;
  return (
    <FocusPage className="items-center justify-center gap-6 py-10 text-center sm:py-12">
      <LiveRefresh events={["order.updated"]} />
      <StatusIllustration tone={paid ? "success" : "warning"} icon={paid ? "check" : "clock"} />
      <div className="flex max-w-sm flex-col gap-2">
        <h1 className="text-xl font-semibold">{paid ? text.paidTitle : text.pendingTitle}</h1>
        <p className="text-sm text-muted-foreground">
          {paid
            ? text.paidBody
            : text.pendingBody(noBreak(formatCompactDateTimeWib(order.payment_expires_at)))}
        </p>
        <p className="text-xs text-muted-foreground">
          {copy.orders.orderNumber}: <span className="font-mono">{order.order_number}</span>
        </p>
      </div>
      <div className="grid w-full max-w-sm grid-cols-2 gap-2">
        <Link href={detailPath} className={buttonVariants({ variant: "outline", size: "lg" })}>
          {text.viewOrder}
        </Link>
        <Link href="/" className={buttonVariants({ size: "lg" })}>
          {text.continueShopping}
        </Link>
      </div>
    </FocusPage>
  );
}
