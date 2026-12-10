import { formatCompactDateTimeWib, formatRupiah, type OrderStatus } from "@preloved/shared";
import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Avatar } from "@/components/catalog/avatar";
import { FocusPage, FocusSection, PriceLine } from "@/components/layout/focus-page";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { StarRating } from "@/components/ui/star-rating";
import { StatusBadge } from "@/components/ui/status-badge";
import type { OrderDetail } from "@/lib/api/order-types";
import { copy } from "@/lib/copy";
import { disputeTone } from "@/lib/status-tones";
import { cn, noBreak } from "@/lib/utils";
import { AddressPreview } from "./address-preview";
import { BuyerOrderBar, DisputeLauncher } from "./buyer-actions";
import { OrderChatButton } from "./order-chat";
import { ReviewForm } from "./review-form";
import { SellerOrderBar } from "./seller-actions";
import { type IllustrationIcon, type IllustrationTone, StatusIllustration } from "./status-illustration";

const visuals: Record<OrderStatus, { tone: IllustrationTone; icon: IllustrationIcon }> = {
  pending_payment: { tone: "warning", icon: "clock" },
  paid: { tone: "success", icon: "box" },
  shipped: { tone: "success", icon: "truck" },
  disputed: { tone: "warning", icon: "alert" },
  completed: { tone: "success", icon: "check" },
  cancelled: { tone: "danger", icon: "x" },
  expired: { tone: "danger", icon: "x" },
  late_paid: { tone: "neutral", icon: "x" },
  refunded: { tone: "neutral", icon: "check" },
  partially_refunded: { tone: "neutral", icon: "check" },
};

function when(date: string): string {
  return noBreak(formatCompactDateTimeWib(date));
}

function autoCompleteNote(order: OrderDetail): string {
  return order.auto_complete_at ? ` ${copy.orders.autoComplete(when(order.auto_complete_at))}` : "";
}

function cancelNote(order: OrderDetail, fallback: string): string {
  return order.cancel_reason_label ? copy.orders.cancelledReason(order.cancel_reason_label) : fallback;
}

function buyerStatus(order: OrderDetail): { title: string; body: string } {
  const text = copy.orders.buyerStatus;
  switch (order.status) {
    case "pending_payment":
      return {
        title: text.pending_payment.title,
        body: text.pending_payment.body(when(order.payment_expires_at)),
      };
    case "shipped":
      return { title: text.shipped.title, body: `${text.shipped.body}${autoCompleteNote(order)}` };
    case "cancelled":
      return { title: text.cancelled.title, body: cancelNote(order, text.cancelled.body) };
    default:
      return text[order.status];
  }
}

function sellerStatus(order: OrderDetail): { title: string; body: string } {
  const text = copy.orders.sellerStatus;
  switch (order.status) {
    case "pending_payment":
      return {
        title: text.pending_payment.title,
        body: text.pending_payment.body(when(order.payment_expires_at)),
      };
    case "paid":
      return {
        title: text.paid.title,
        body: text.paid.body(order.ship_deadline_at ? when(order.ship_deadline_at) : null),
      };
    case "shipped":
      return { title: text.shipped.title, body: `${text.shipped.body}${autoCompleteNote(order)}` };
    case "cancelled":
      return { title: text.cancelled.title, body: cancelNote(order, text.cancelled.body) };
    default:
      return text[order.status];
  }
}

function reachedSteps(order: OrderDetail): number {
  if (order.completed_at) return 3;
  if (order.shipped_at) return 2;
  return 1;
}

function OrderStepper({ reached }: { reached: number }) {
  const labels = copy.orders.steps;
  const steps = [labels.placed, labels.shipped, labels.received];
  return (
    <ol aria-label={copy.orders.progress} className="flex items-start">
      {steps.map((label, index) => {
        const done = index < reached;
        return (
          <li
            key={label}
            aria-current={index === reached - 1 ? "step" : undefined}
            data-step-done={done ? "true" : "false"}
            className="relative flex flex-1 flex-col items-center gap-1.5"
          >
            {index > 0 ? (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute right-1/2 left-[-50%] top-3.5 h-0.5",
                  done ? "bg-primary" : "bg-border",
                )}
              />
            ) : null}
            <span
              className={cn(
                "relative z-10 flex size-7 items-center justify-center rounded-full text-xs font-semibold",
                done
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-background text-muted-foreground",
              )}
            >
              {index + 1}
            </span>
            <span className={cn("text-xs", done ? "font-medium text-foreground" : "text-muted-foreground")}>
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 text-sm">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-right">{children}</dd>
    </div>
  );
}

function PartySection({ order, isSeller }: { order: OrderDetail; isSeller: boolean }) {
  const party = isSeller ? order.buyer : order.seller;
  const city = isSeller ? (order.shipping_address?.city_name ?? null) : order.origin_city;
  return (
    <FocusSection title={isSeller ? copy.orders.buyer : copy.orders.seller} labelId="order-party">
      <div className="flex items-center gap-3">
        <Avatar name={party.name} url={party.avatar_url} size={44} />
        <div className="flex min-w-0 flex-1 flex-col text-sm">
          {party.username && !isSeller ? (
            <Link href={`/sellers/${party.username}`} className="truncate font-medium hover:underline">
              {party.name}
            </Link>
          ) : (
            <span className="truncate font-medium">{party.name}</span>
          )}
          {city ? <span className="truncate text-muted-foreground">{city}</span> : null}
        </div>
        <OrderChatButton orderNumber={order.order_number} />
      </div>
    </FocusSection>
  );
}

export function OrderView({ order }: { order: OrderDetail }) {
  const isSeller = order.role === "selling";
  const visual = visuals[order.status];
  const status = isSeller ? sellerStatus(order) : buyerStatus(order);
  const address = order.shipping_address;
  const comparePrice = order.product.compare_price;
  return (
    <FocusPage
      title={copy.orders.detailTitle}
      backHref={isSeller ? "/dashboard/orders" : "/account/orders"}
      bar={isSeller ? <SellerOrderBar order={order} /> : <BuyerOrderBar order={order} />}
    >
      <FocusSection className="flex flex-col gap-5">
        <OrderStepper reached={reachedSteps(order)} />
        <div className="flex flex-col items-center gap-3 text-center">
          <StatusIllustration tone={visual.tone} icon={visual.icon} className="size-28" />
          <div className="flex flex-col gap-1">
            <h2 data-order-status-title="" className="text-lg font-semibold">
              {status.title}
            </h2>
            <p className="text-sm text-muted-foreground">{status.body}</p>
          </div>
        </div>
        <dl className="flex flex-col gap-2 border-t border-border pt-4">
          <InfoRow label={copy.orders.purchaseDate}>
            <span className="whitespace-nowrap">{formatCompactDateTimeWib(order.created_at)}</span>
          </InfoRow>
          <InfoRow label={copy.orders.orderNumber}>
            <span className="font-mono">{order.order_number}</span>
          </InfoRow>
        </dl>
      </FocusSection>
      {order.refunded_at && order.dispute?.refund_amount && !isSeller ? (
        <Alert variant="success">{copy.orders.refunded(formatRupiah(order.dispute.refund_amount))}</Alert>
      ) : null}
      {order.dispute ? (
        <FocusSection
          title={copy.orders.disputeTitle}
          labelId="order-dispute"
          action={
            <StatusBadge tone={disputeTone[order.dispute.status]}>{order.dispute.status_label}</StatusBadge>
          }
        >
          {order.status === "disputed" ? (
            <p className="text-sm text-muted-foreground">{copy.orders.disputeOpenHint}</p>
          ) : (
            <Link
              href={`/disputes/${order.dispute.id}`}
              className={buttonVariants({ variant: "outline", size: "sm", className: "w-full sm:w-auto" })}
            >
              <ShieldAlert aria-hidden="true" className="size-4" />
              {copy.orders.viewDispute}
            </Link>
          )}
        </FocusSection>
      ) : null}
      <FocusSection title={copy.orders.product} labelId="order-product">
        <div className="flex gap-3">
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
          <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
            <Link
              href={`/products/${order.product.slug}`}
              className="line-clamp-2 font-medium hover:underline"
            >
              {order.product.title}
            </Link>
            <p className="truncate text-muted-foreground">
              {order.product.brand} · {order.product.size}
            </p>
            <PriceLine
              price={formatRupiah(order.item_price)}
              comparePrice={comparePrice ? formatRupiah(comparePrice) : null}
            />
          </div>
        </div>
      </FocusSection>
      <FocusSection title={copy.orders.shippingTitle} labelId="order-shipping">
        <dl className="flex flex-col gap-3">
          <InfoRow label={copy.orders.address}>
            {address ? <AddressPreview address={address} /> : copy.orders.addressHidden}
          </InfoRow>
          <InfoRow label={copy.orders.courier}>{order.courier_label ?? copy.orders.notYet}</InfoRow>
          <InfoRow label={copy.orders.resi}>
            {order.tracking_number ? (
              <span className="font-mono">{order.tracking_number}</span>
            ) : (
              copy.orders.notYet
            )}
          </InfoRow>
        </dl>
      </FocusSection>
      {!isSeller && order.actions.dispute ? (
        <FocusSection title={copy.orders.complainTitle} labelId="order-complain">
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              {copy.orders.complainBody(order.auto_complete_at ? when(order.auto_complete_at) : "")}
            </p>
            <DisputeLauncher orderNumber={order.order_number} />
          </div>
        </FocusSection>
      ) : null}
      <PartySection order={order} isSeller={isSeller} />
      <FocusSection title={copy.orders.paymentBreakdown} labelId="order-amounts">
        <dl className="flex flex-col gap-2">
          <InfoRow label={copy.orders.itemPrice}>
            <span className="flex items-baseline justify-end gap-2">
              {comparePrice ? (
                <s className="text-xs text-muted-foreground">{formatRupiah(comparePrice)}</s>
              ) : null}
              {formatRupiah(order.item_price)}
            </span>
          </InfoRow>
          <InfoRow label={copy.orders.shipping}>
            {order.shipping_cost > 0 ? formatRupiah(order.shipping_cost) : copy.checkout.freeShipping}
          </InfoRow>
          <div className="flex items-start justify-between gap-4 border-t border-border pt-2 text-sm font-semibold">
            <dt>{copy.orders.total}</dt>
            <dd>{formatRupiah(order.total_amount)}</dd>
          </div>
          {isSeller && order.platform_fee_amount !== null ? (
            <InfoRow
              label={copy.orders.platformFee}
            >{`− ${formatRupiah(order.platform_fee_amount)}`}</InfoRow>
          ) : null}
          {isSeller && order.seller_net_amount !== null ? (
            <div className="flex items-start justify-between gap-4 border-t border-border pt-2 text-sm font-semibold">
              <dt>{copy.orders.netAmount}</dt>
              <dd className="text-primary">{formatRupiah(order.seller_net_amount)}</dd>
            </div>
          ) : null}
        </dl>
      </FocusSection>
      {order.review ? (
        <FocusSection title={isSeller ? copy.reviews.received : copy.reviews.yours} labelId="order-review">
          <p>
            <StarRating rating={order.review.rating} />
          </p>
          {order.review.comment ? (
            <p className="mt-1 text-sm whitespace-pre-line">{order.review.comment}</p>
          ) : null}
          {order.review.status === "hidden" ? (
            <p className="mt-1 text-xs text-muted-foreground">{copy.reviews.hidden}</p>
          ) : null}
        </FocusSection>
      ) : null}
      {order.actions.review ? (
        <FocusSection title={copy.reviews.title} labelId="order-review-form">
          {order.review_deadline_at ? (
            <p className="mb-3 text-sm text-muted-foreground">
              {copy.orders.reviewDeadline(when(order.review_deadline_at))}
            </p>
          ) : null}
          <ReviewForm orderNumber={order.order_number} />
        </FocusSection>
      ) : null}
    </FocusPage>
  );
}
