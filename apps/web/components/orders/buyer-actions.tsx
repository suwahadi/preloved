"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { OpenDisputeForm } from "@/components/disputes/open-dispute-form";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { OrderDetail } from "@/lib/api/order-types";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";
import { PayButton } from "./pay-button";
import { ReviewForm } from "./review-form";

export function BuyerActions({ order }: { order: OrderDetail }) {
  const router = useRouter();
  const param = { orderNumber: order.order_number };
  const cancel = useAction(async () => unwrap(api.orders[":orderNumber"].cancel.$post({ param, json: {} })));
  const confirm = useAction(async () => unwrap(api.orders[":orderNumber"].confirm.$post({ param })));
  const sync = useAction(async () => unwrap(api.orders[":orderNumber"]["sync-payment"].$post({ param })));

  async function run(action: { run: () => Promise<unknown> }, message?: string) {
    if (message && !window.confirm(message)) return;
    if (await action.run()) router.refresh();
  }

  const error = cancel.error ?? confirm.error ?? sync.error;
  const { actions } = order;
  if (
    !actions.pay &&
    !actions.cancel &&
    !actions.confirm &&
    !actions.invoice &&
    !actions.dispute &&
    !actions.review &&
    order.status !== "pending_payment"
  ) {
    return null;
  }
  return (
    <div className="flex flex-col gap-3">
      {actions.review ? <ReviewForm orderNumber={order.order_number} /> : null}
      <div className="flex flex-wrap gap-2">
        {actions.pay ? (
          <PayButton
            orderNumber={order.order_number}
            token={order.payment?.snap_token ?? null}
            redirectUrl={order.payment?.redirect_url ?? null}
          />
        ) : null}
        {order.status === "pending_payment" ? (
          <Button variant="outline" disabled={sync.pending} onClick={() => run(sync)}>
            {copy.orders.checkPayment}
          </Button>
        ) : null}
        {actions.confirm ? (
          <Button disabled={confirm.pending} onClick={() => run(confirm, copy.orders.confirmReceived)}>
            {copy.orders.confirm}
          </Button>
        ) : null}
        {actions.invoice ? (
          <Link
            href={`/account/orders/${order.order_number}/invoice`}
            className={buttonVariants({ variant: "outline" })}
          >
            {copy.orders.invoice}
          </Link>
        ) : null}
        {actions.cancel ? (
          <Button
            variant="ghost"
            disabled={cancel.pending}
            onClick={() => run(cancel, copy.orders.confirmCancelBuyer)}
          >
            {copy.orders.cancel}
          </Button>
        ) : null}
      </div>
      {actions.dispute ? <OpenDisputeForm orderNumber={order.order_number} /> : null}
      {error ? <Alert variant="error">{error}</Alert> : null}
    </div>
  );
}
