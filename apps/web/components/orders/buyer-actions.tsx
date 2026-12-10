"use client";

import { EllipsisVertical, FileText, MessageCircle, RefreshCw, ShieldAlert, XCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useId, useRef, useState } from "react";
import { OpenDisputeForm } from "@/components/disputes/open-dispute-form";
import { Button } from "@/components/ui/button";
import { type ConfirmOptions, useConfirm } from "@/components/ui/confirm-dialog";
import { Sheet } from "@/components/ui/sheet";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { OrderDetail } from "@/lib/api/order-types";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";
import { useDismiss } from "@/lib/hooks/use-dismiss";
import { cn } from "@/lib/utils";
import { useStartChat } from "./chat-seller-button";
import { usePayment } from "./pay-button";

const menuItemClass =
  "flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-foreground hover:bg-muted disabled:opacity-50";

export function BuyerOrderBar({ order }: { order: OrderDetail }) {
  const router = useRouter();
  const param = { orderNumber: order.order_number };
  const ask = useConfirm();
  const dialogs = copy.dialogs;
  const payment = usePayment();
  const chat = useStartChat(order.product.id);
  const [menuOpen, setMenuOpen] = useState(false);
  const [disputing, setDisputing] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const closeDispute = useCallback(() => setDisputing(false), []);
  useDismiss(menuOpen, closeMenu, containerRef, triggerRef);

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
    setMenuOpen(false);
    if (options && !(await ask(options))) return;
    if (await action.run()) router.refresh();
  }

  const { actions } = order;
  const primary = actions.pay ? "pay" : actions.confirm ? "confirm" : "chat";
  const hasMenu =
    primary !== "chat" ||
    order.status === "pending_payment" ||
    actions.invoice ||
    actions.dispute ||
    actions.cancel;

  return (
    <div className="flex flex-col gap-2">
      {payment.error ? (
        <p role="alert" className="text-xs text-destructive">
          {payment.error}
        </p>
      ) : null}
      <div ref={containerRef} className="relative flex items-center gap-2">
        {primary === "pay" ? (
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
        ) : null}
        {primary === "confirm" ? (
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
        ) : null}
        {primary === "chat" ? (
          <Button size="lg" className="flex-1" disabled={chat.pending} onClick={chat.open}>
            <MessageCircle aria-hidden="true" className="size-4" />
            {copy.orders.chatSeller}
          </Button>
        ) : null}
        {hasMenu ? (
          <Button
            ref={triggerRef}
            variant="outline"
            size="lg"
            className="w-11 shrink-0 px-0"
            aria-label={copy.orders.moreActions}
            aria-expanded={menuOpen}
            aria-controls={menuId}
            onClick={() => setMenuOpen((value) => !value)}
          >
            <EllipsisVertical aria-hidden="true" className="size-5" />
          </Button>
        ) : null}
        <div
          id={menuId}
          hidden={!menuOpen || !hasMenu}
          className="absolute bottom-full right-0 z-40 mb-2 w-60 rounded-lg border border-border bg-background p-1 shadow-lg"
        >
          {primary !== "chat" ? (
            <button
              type="button"
              className={menuItemClass}
              disabled={chat.pending}
              onClick={() => {
                setMenuOpen(false);
                chat.open();
              }}
            >
              <MessageCircle aria-hidden="true" className="size-4 text-muted-foreground" />
              {copy.orders.chatSeller}
            </button>
          ) : null}
          {order.status === "pending_payment" ? (
            <button type="button" className={menuItemClass} disabled={sync.pending} onClick={() => run(sync)}>
              <RefreshCw aria-hidden="true" className="size-4 text-muted-foreground" />
              {copy.orders.checkPayment}
            </button>
          ) : null}
          {actions.invoice ? (
            <Link href={`/account/orders/${order.order_number}/invoice`} className={menuItemClass}>
              <FileText aria-hidden="true" className="size-4 text-muted-foreground" />
              {copy.orders.invoice}
            </Link>
          ) : null}
          {actions.dispute ? (
            <button
              type="button"
              className={menuItemClass}
              onClick={() => {
                setMenuOpen(false);
                setDisputing(true);
              }}
            >
              <ShieldAlert aria-hidden="true" className="size-4 text-muted-foreground" />
              {copy.orders.complain}
            </button>
          ) : null}
          {actions.cancel ? (
            <button
              type="button"
              className={cn(menuItemClass, "text-destructive")}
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
              <XCircle aria-hidden="true" className="size-4" />
              {copy.orders.cancel}
            </button>
          ) : null}
        </div>
      </div>
      <Sheet open={disputing} onClose={closeDispute} title={copy.disputes.openTitle}>
        <OpenDisputeForm orderNumber={order.order_number} onCancel={closeDispute} />
      </Sheet>
    </div>
  );
}
