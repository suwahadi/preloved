"use client";

import { formatCompactDateTimeWib } from "@preloved/shared";
import { ChevronRight, Headset, Mail, MessageCircle, ShieldAlert, ShieldCheck, XCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useCallback, useState } from "react";
import { MenuIcon, MenuText, menuRowClass } from "@/components/account/menu-list";
import { ProtectionDetails } from "@/components/catalog/purchase-protection";
import { OpenDisputeForm } from "@/components/disputes/open-dispute-form";
import { buttonVariants } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Sheet } from "@/components/ui/sheet";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { OrderDetail } from "@/lib/api/order-types";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";
import { noBreak } from "@/lib/utils";

export type SupportContact = { whatsapp: string | null; email: string | null };

type Panel = "guarantee" | "dispute" | "support" | null;

const text = copy.orders.help;

function HelpRow({
  icon,
  label,
  hint,
  tone,
  onClick,
}: {
  icon: typeof ShieldCheck;
  label: string;
  hint?: string;
  tone?: "danger";
  onClick: () => void;
}) {
  return (
    <li>
      <button type="button" onClick={onClick} aria-haspopup="dialog" className={menuRowClass}>
        <MenuIcon icon={icon} tone={tone === "danger" ? "danger" : "default"} />
        <MenuText label={label} hint={hint} tone={tone} />
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </button>
    </li>
  );
}

function whatsappUrl(phone: string, message: string): string {
  return `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`;
}

function mailtoUrl(email: string, subject: string, body: string): string {
  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function SupportLinks({ support, orderNumber }: { support: SupportContact; orderNumber: string }) {
  const message = text.supportMessage(orderNumber);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">{text.supportBody}</p>
      {support.whatsapp ? (
        <a
          href={whatsappUrl(support.whatsapp, message)}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants({ size: "lg", className: "w-full" })}
        >
          <MessageCircle aria-hidden="true" className="size-4" />
          {text.whatsapp}
        </a>
      ) : null}
      {support.email ? (
        <a
          href={mailtoUrl(support.email, text.supportSubject(orderNumber), message)}
          className={buttonVariants({ size: "lg", variant: "outline", className: "w-full" })}
        >
          <Mail aria-hidden="true" className="size-4" />
          {text.email}
        </a>
      ) : null}
    </div>
  );
}

export function OrderHelp({ order, support }: { order: OrderDetail; support: SupportContact }) {
  const router = useRouter();
  const ask = useConfirm();
  const [panel, setPanel] = useState<Panel>(null);
  const close = useCallback(() => setPanel(null), []);
  const isBuyer = order.role === "buying";
  const dialogs = copy.dialogs;
  const cancel = useAction(
    async () =>
      unwrap(
        api.orders[":orderNumber"].cancel.$post({ param: { orderNumber: order.order_number }, json: {} }),
      ),
    { successToast: dialogs.cancelBuyer.done, errorToast: true },
  );

  async function onCancel() {
    const confirmed = await ask({
      title: dialogs.cancelBuyer.title,
      description: dialogs.cancelBuyer.body,
      confirmLabel: dialogs.cancelBuyer.action,
      cancelLabel: dialogs.keep,
      tone: "danger",
    });
    if (confirmed && (await cancel.run())) router.refresh();
  }

  const rows: ReactNode[] = [];
  if (isBuyer) {
    rows.push(
      <HelpRow
        key="guarantee"
        icon={ShieldCheck}
        label={text.guarantee}
        hint={text.guaranteeHint}
        onClick={() => setPanel("guarantee")}
      />,
    );
    if (order.actions.dispute && !order.dispute) {
      rows.push(
        <HelpRow
          key="dispute"
          icon={ShieldAlert}
          label={text.complain}
          hint={
            order.auto_complete_at
              ? text.complainUntil(noBreak(formatCompactDateTimeWib(order.auto_complete_at)))
              : undefined
          }
          onClick={() => setPanel("dispute")}
        />,
      );
    }
    if (order.actions.cancel) {
      rows.push(
        <HelpRow
          key="cancel"
          icon={XCircle}
          label={text.cancel}
          hint={text.cancelHint}
          tone="danger"
          onClick={onCancel}
        />,
      );
    }
  }
  if (support.whatsapp || support.email) {
    rows.push(
      <HelpRow
        key="support"
        icon={Headset}
        label={text.support}
        hint={text.supportHint}
        onClick={() => setPanel("support")}
      />,
    );
  }
  if (rows.length === 0) return null;

  return (
    <section
      aria-labelledby="order-help"
      className="overflow-hidden rounded-lg border border-border bg-background"
    >
      <h2 id="order-help" className="px-4 pt-4 pb-1 text-sm font-semibold">
        {text.title}
      </h2>
      <ul className="divide-y divide-border">{rows}</ul>
      <Sheet open={panel === "guarantee"} onClose={close} title={copy.product.protection.sheetTitle}>
        <ProtectionDetails />
      </Sheet>
      <Sheet open={panel === "dispute"} onClose={close} title={copy.disputes.openTitle}>
        <OpenDisputeForm orderNumber={order.order_number} onCancel={close} />
      </Sheet>
      <Sheet open={panel === "support"} onClose={close} title={text.supportSheet}>
        <SupportLinks support={support} orderNumber={order.order_number} />
      </Sheet>
    </section>
  );
}
