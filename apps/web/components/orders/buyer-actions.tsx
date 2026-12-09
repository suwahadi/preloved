"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { OpenDisputeForm } from "@/components/disputes/open-dispute-form";
import { Button, buttonVariants } from "@/components/ui/button";
import { type ConfirmOptions, useConfirm } from "@/components/ui/confirm-dialog";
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
  const ask = useConfirm();
  const dialogs = copy.dialogs;
  const cancel = useAction(async () => unwrap(api.orders[":orderNumber"].cancel.$post({ param, json: {} })), {
    successToast: dialogs.cancelBuyer.done,
    errorToast: true,
  });
  const confirm = useAction(async () => unwrap(api.orders[":orderNumber"].confirm.$post({ param })), {
    successToast: dialogs.received.done,
    errorToast: true,
  });
  const sync = useAction(async () => unwrap(api.orders[":orderNumber"]["sync-payment"].$post({ param })), {
    errorToast: true,
  });

  async function run(action: { run: () => Promise<unknown> }, options?: ConfirmOptions) {
    if (options && !(await ask(options))) return;
    if (await action.run()) router.refresh();
  }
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
          <Button
            disabled={confirm.pending}
            onClick={() =>
              run(confirm, {
                title: dialogs.received.title,
                description: dialogs.received.body,
                confirmLabel: dialogs.received.action,
                tone: "primary",
              })
            }
          >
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
            onClick={() =>
              run(cancel, {
                title: dialogs.cancelBuyer.title,
                description: dialogs.cancelBuyer.body,
                confirmLabel: dialogs.cancelBuyer.action,
                cancelLabel: dialogs.keep,
                tone: "danger",
              })
            }
          >
            {copy.orders.cancel}
          </Button>
        ) : null}
      </div>
      {actions.dispute ? <OpenDisputeForm orderNumber={order.order_number} /> : null}
    </div>
  );
}
