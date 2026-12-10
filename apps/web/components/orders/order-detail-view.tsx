import { formatDateTimeWib, formatRupiah } from "@preloved/shared";
import Link from "next/link";
import type { ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import type { OrderDetail } from "@/lib/api/order-types";
import { copy } from "@/lib/copy";
import { OrderStatusBadge } from "./order-list";

function statusNotice(order: OrderDetail): { variant: "info" | "warning" | "success"; text: string } | null {
  const isBuyer = order.role === "buying";
  switch (order.status) {
    case "pending_payment":
      return isBuyer
        ? { variant: "warning", text: copy.orders.payBefore(formatDateTimeWib(order.payment_expires_at)) }
        : null;
    case "paid":
      return { variant: "info", text: isBuyer ? copy.orders.paidNotice : copy.orders.sellerPaidNotice };
    case "shipped":
      return order.auto_complete_at
        ? { variant: "info", text: copy.orders.autoComplete(formatDateTimeWib(order.auto_complete_at)) }
        : null;
    case "expired":
      return { variant: "warning", text: copy.orders.expiredNotice };
    case "late_paid":
      return isBuyer ? { variant: "warning", text: copy.orders.lateNotice } : null;
    case "cancelled":
      return order.cancel_reason_label
        ? { variant: "warning", text: copy.orders.cancelledReason(order.cancel_reason_label) }
        : null;
    default:
      return null;
  }
}

function Row({ label, value, strong }: { label: string; value: ReactNode; strong?: boolean }) {
  return (
    <>
      <dt className={strong ? "pt-2 font-semibold" : "text-muted-foreground"}>{label}</dt>
      <dd className={strong ? "pt-2 text-right font-semibold" : "text-right"}>{value}</dd>
    </>
  );
}

export function OrderDetailView({
  order,
  actions,
  showOrderNumber = true,
}: {
  order: OrderDetail;
  actions: ReactNode;
  showOrderNumber?: boolean;
}) {
  const notice = statusNotice(order);
  const isSeller = order.role === "selling";
  const address = order.shipping_address;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <OrderStatusBadge status={order.status} />
        {showOrderNumber ? (
          <span className="text-sm text-muted-foreground">
            {copy.orders.orderNumber}: <span className="font-mono">{order.order_number}</span>
          </span>
        ) : null}
      </div>
      {notice ? <Alert variant={notice.variant}>{notice.text}</Alert> : null}
      {order.refunded_at && order.dispute?.refund_amount && !isSeller ? (
        <Alert variant="success">{copy.orders.refunded(formatRupiah(order.dispute.refund_amount))}</Alert>
      ) : null}
      {order.dispute ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-4">
          <span className="text-sm font-medium">{copy.orders.disputeStatus(order.dispute.status_label)}</span>
          <Link
            href={`/disputes/${order.dispute.id}`}
            className="text-sm font-medium text-primary hover:underline"
          >
            {copy.orders.viewDispute}
          </Link>
        </div>
      ) : null}
      {order.actions.review && order.review_deadline_at ? (
        <p className="text-sm text-muted-foreground">
          {copy.orders.reviewDeadline(formatDateTimeWib(order.review_deadline_at))}
        </p>
      ) : null}
      {actions}
      {order.review ? (
        <section aria-labelledby="order-review" className="rounded-lg border border-border p-4">
          <h2 id="order-review" className="mb-1 font-semibold">
            {isSeller ? copy.reviews.received : copy.reviews.yours}
          </h2>
          <p
            className="text-warning-foreground"
            role="img"
            aria-label={copy.reviews.star(order.review.rating)}
          >
            {"★".repeat(order.review.rating)}
            <span className="text-muted-foreground/30">{"★".repeat(5 - order.review.rating)}</span>
          </p>
          {order.review.comment ? (
            <p className="mt-1 text-sm whitespace-pre-line">{order.review.comment}</p>
          ) : null}
          {order.review.status === "hidden" ? (
            <p className="mt-1 text-xs text-muted-foreground">{copy.reviews.hidden}</p>
          ) : null}
        </section>
      ) : null}
      <section className="flex gap-4 rounded-lg border border-border p-4">
        <div className="size-20 shrink-0 overflow-hidden rounded-md bg-muted">
          {order.product.thumbnail ? (
            <img
              src={order.product.thumbnail.thumb}
              alt=""
              width={80}
              height={80}
              className="size-full object-cover"
            />
          ) : null}
        </div>
        <div className="min-w-0 flex-1">
          <Link href={`/products/${order.product.slug}`} className="font-medium hover:underline">
            {order.product.title}
          </Link>
          <p className="text-sm text-muted-foreground">
            {order.product.brand} · {order.product.size}
          </p>
          <p className="mt-1 text-sm">
            {isSeller ? copy.orders.buyer : copy.orders.seller}: {order.counterpart.name}
            {order.counterpart.username && !isSeller ? (
              <>
                {" "}
                (
                <Link href={`/sellers/${order.counterpart.username}`} className="hover:underline">
                  @{order.counterpart.username}
                </Link>
                )
              </>
            ) : null}
          </p>
        </div>
      </section>
      <section aria-labelledby="order-amounts" className="rounded-lg border border-border p-4">
        <h2 id="order-amounts" className="mb-2 font-semibold">
          {copy.orders.paymentBreakdown}
        </h2>
        <dl className="grid grid-cols-[1fr_auto] gap-y-1 text-sm">
          <Row label={copy.orders.itemPrice} value={formatRupiah(order.item_price)} />
          <Row label={copy.orders.shipping} value={formatRupiah(order.shipping_cost)} />
          <Row label={copy.orders.total} value={formatRupiah(order.total_amount)} strong />
          {isSeller && order.platform_fee_amount !== null ? (
            <Row label={copy.orders.platformFee} value={`− ${formatRupiah(order.platform_fee_amount)}`} />
          ) : null}
          {isSeller && order.seller_net_amount !== null ? (
            <Row label={copy.orders.netAmount} value={formatRupiah(order.seller_net_amount)} strong />
          ) : null}
        </dl>
      </section>
      <section
        aria-labelledby="order-shipping"
        className="grid gap-4 rounded-lg border border-border p-4 sm:grid-cols-2"
      >
        <div>
          <h2 id="order-shipping" className="mb-1 font-semibold">
            {copy.orders.shippingAddress}
          </h2>
          {address ? (
            <p className="text-sm">
              {address.recipient_name} · {address.phone}
              <br />
              {address.full_address}, {address.district}, {address.city_name}, {address.province_name}{" "}
              {address.postal_code}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">{copy.orders.addressHidden}</p>
          )}
          {order.origin_city ? (
            <p className="mt-2 text-xs text-muted-foreground">
              {copy.orders.origin}: {order.origin_city}
            </p>
          ) : null}
        </div>
        {order.tracking_number ? (
          <div>
            <h2 className="mb-1 font-semibold">{copy.orders.courier}</h2>
            <p className="text-sm">{order.courier_label}</p>
            <p className="text-sm">
              {copy.orders.tracking}: <span className="font-mono">{order.tracking_number}</span>
            </p>
          </div>
        ) : null}
      </section>
      <section aria-labelledby="order-timeline" className="rounded-lg border border-border p-4">
        <h2 id="order-timeline" className="mb-2 font-semibold">
          {copy.orders.timeline}
        </h2>
        <ol className="flex flex-col gap-3 text-sm sm:gap-2">
          {order.events.map((event) => (
            <li
              key={`${event.to_status}-${event.created_at}`}
              className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3"
            >
              <span className="flex flex-wrap items-baseline gap-x-1.5">
                <span className="font-medium">{event.label}</span>
                <span className="text-xs text-muted-foreground">{copy.orders.actor[event.actor_type]}</span>
              </span>
              <time
                dateTime={event.created_at}
                className="text-xs text-muted-foreground sm:shrink-0 sm:text-right sm:text-sm"
              >
                {formatDateTimeWib(event.created_at)}
              </time>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
