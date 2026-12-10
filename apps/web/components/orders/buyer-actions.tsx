"use client";

import { FileText, MessageCircle, RefreshCw, ShieldAlert, XCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { OpenDisputeForm } from "@/components/disputes/open-dispute-form";
import { Button, buttonVariants } from "@/components/ui/button";
import { type ConfirmOptions, useConfirm } from "@/components/ui/confirm-dialog";
import { Sheet } from "@/components/ui/sheet";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { OrderDetail } from "@/lib/api/order-types";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";
import { OrderBar, type OrderMenuItem } from "./order-bar";
import { useOrderChat } from "./order-chat";
import { usePayment } from "./pay-button";

function complainHint(order: OrderDetail): string | undefined {
  if (order.actions.dispute) return undefined;
  if (order.status === "pending_payment" || order.status === "paid") return copy.orders.complainLater;
  if (order.status === "shipped" || order.status === "completed") return copy.orders.complainClosed;
  return copy.orders.complainUnavailable;
}

export function DisputeLauncher({ orderNumber }: { orderNumber: string }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <Button variant="outline" className="self-start" onClick={() => setOpen(true)}>
        <ShieldAlert aria-hidden="true" className="size-4" />
        {copy.orders.complain}
      </Button>
      <Sheet open={open} onClose={close} title={copy.disputes.openTitle}>
        <OpenDisputeForm orderNumber={orderNumber} onCancel={close} />
      </Sheet>
    </>
  );
}

export function BuyerOrderBar({ order }: { order: OrderDetail }) {
  const router = useRouter();
  const param = { orderNumber: order.order_number };
  const ask = useConfirm();
  const dialogs = copy.dialogs;
  const payment = usePayment();
  const chat = useOrderChat(order.order_number);
  const [disputing, setDisputing] = useState(false);
  const closeDispute = useCallback(() => setDisputing(false), []);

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
  const disputeHref = order.dispute ? `/disputes/${order.dispute.id}` : null;
  const primaryKind = actions.pay
    ? "pay"
    : actions.confirm
      ? "confirm"
      : order.status === "disputed" && disputeHref
        ? "dispute"
        : "chat";
  const items: OrderMenuItem[] = [];
  if (primaryKind !== "chat") {
    items.push({ key: "chat", label: copy.orders.chatSeller, icon: MessageCircle, onSelect: chat.open });
  }
  if (order.status === "pending_payment") {
    items.push({ key: "sync", label: copy.orders.checkPayment, icon: RefreshCw, onSelect: () => run(sync) });
  }
  if (actions.invoice) {
    items.push({
      key: "invoice",
      label: copy.orders.invoice,
      icon: FileText,
      href: `/account/orders/${order.order_number}/invoice`,
    });
  }
  if (disputeHref) {
    if (primaryKind !== "dispute") {
      items.push({ key: "dispute", label: copy.orders.viewDispute, icon: ShieldAlert, href: disputeHref });
    }
  } else {
    items.push({
      key: "dispute",
      label: copy.orders.complain,
      icon: ShieldAlert,
      disabled: !actions.dispute,
      hint: complainHint(order),
      onSelect: () => setDisputing(true),
    });
  }
  if (actions.cancel) {
    items.push({
      key: "cancel",
      label: copy.orders.cancel,
      icon: XCircle,
      danger: true,
      onSelect: () =>
        run(cancel, {
          title: dialogs.cancelBuyer.title,
          description: dialogs.cancelBuyer.body,
          confirmLabel: dialogs.cancelBuyer.action,
          cancelLabel: dialogs.keep,
          tone: "danger",
        }),
    });
  }

  const primary =
    primaryKind === "pay" ? (
      <Button
        size="lg"
        className="flex-1"
        disabled={payment.pending}
        onClick={() =>
          payment.pay(
            order.order_number,
            order.payment?.snap_token ?? null,
            order.payment?.redirect_url ?? null,
          )
        }
      >
        {payment.pending ? copy.checkout.paying : copy.orders.payNow}
      </Button>
    ) : primaryKind === "confirm" ? (
      <Button
        size="lg"
        className="flex-1"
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
    ) : primaryKind === "dispute" && disputeHref ? (
      <Link href={disputeHref} className={buttonVariants({ size: "lg", className: "flex-1" })}>
        <ShieldAlert aria-hidden="true" className="size-4" />
        {copy.orders.viewDispute}
      </Link>
    ) : (
      <Button size="lg" className="flex-1" disabled={chat.pending} onClick={chat.open}>
        <MessageCircle aria-hidden="true" className="size-4" />
        {copy.orders.chatSeller}
      </Button>
    );

  return (
    <>
      <OrderBar
        primary={primary}
        items={items}
        notice={
          payment.error ? (
            <p role="alert" className="text-xs text-destructive">
              {payment.error}
            </p>
          ) : null
        }
      />
      <Sheet open={disputing} onClose={closeDispute} title={copy.disputes.openTitle}>
        <OpenDisputeForm orderNumber={order.order_number} onCancel={closeDispute} />
      </Sheet>
    </>
  );
}
