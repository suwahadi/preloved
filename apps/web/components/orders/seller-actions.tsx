"use client";

import {
  type CourierCode,
  courierCodes,
  courierLabels,
  formatCompactDateTimeWib,
  type SellerCancelReason,
  sellerCancelReasonLabels,
  sellerCancelReasons,
} from "@preloved/shared";
import { MessageCircle, PencilLine, ShieldAlert, Truck, XCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useCallback, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { FormField } from "@/components/ui/form-field";
import { SelectField, TextareaField } from "@/components/ui/select-field";
import { Sheet } from "@/components/ui/sheet";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { OrderDetail } from "@/lib/api/order-types";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";
import { noBreak } from "@/lib/utils";
import { OrderBar, type OrderMenuItem } from "./order-bar";
import { useOrderChat } from "./order-chat";

const courierOptions = courierCodes.map((code) => ({ value: code, label: courierLabels[code] }));
const reasonOptions = sellerCancelReasons.map((reason) => ({
  value: reason,
  label: sellerCancelReasonLabels[reason],
}));

type FormProps = { orderNumber: string; onDone: () => void };

function ShipForm({ orderNumber, deadline, onDone }: FormProps & { deadline: string | null }) {
  const router = useRouter();
  const [courier, setCourier] = useState<CourierCode>("jne");
  const [courierName, setCourierName] = useState("");
  const [tracking, setTracking] = useState("");
  const ship = useAction(
    async () =>
      unwrap(
        api.orders[":orderNumber"].ship.$post({
          param: { orderNumber },
          json: {
            courier_code: courier,
            tracking_number: tracking.trim(),
            ...(courier === "other" ? { courier_name: courierName.trim() } : {}),
          },
        }),
      ),
    { successToast: copy.dialogs.shipped },
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await ship.run()) {
      onDone();
      router.refresh();
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      {deadline ? (
        <p className="text-sm text-muted-foreground">
          {copy.orders.shipBefore(noBreak(formatCompactDateTimeWib(deadline)))}
        </p>
      ) : null}
      <SelectField
        id="courier"
        label={copy.orders.courier}
        options={courierOptions}
        value={courier}
        onChange={(event) => setCourier(event.target.value as CourierCode)}
        error={ship.fieldErrors.courier_code}
      />
      {courier === "other" ? (
        <FormField
          id="courier-name"
          label={copy.orders.courierName}
          value={courierName}
          maxLength={60}
          onChange={(event) => setCourierName(event.target.value)}
          error={ship.fieldErrors.courier_name}
        />
      ) : null}
      <FormField
        id="tracking"
        label={copy.orders.tracking}
        value={tracking}
        maxLength={40}
        autoComplete="off"
        onChange={(event) => setTracking(event.target.value)}
        error={ship.fieldErrors.tracking_number}
      />
      {ship.error && Object.keys(ship.fieldErrors).length === 0 ? (
        <Alert variant="error">{ship.error}</Alert>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" onClick={onDone}>
          {copy.common.cancel}
        </Button>
        <Button type="submit" disabled={ship.pending}>
          {copy.orders.ship}
        </Button>
      </div>
    </form>
  );
}

function CancelForm({ orderNumber, onDone }: FormProps) {
  const router = useRouter();
  const [reason, setReason] = useState<SellerCancelReason>("item_damaged");
  const [note, setNote] = useState("");
  const confirm = useConfirm();
  const text = copy.dialogs.cancelSeller;
  const cancel = useAction(
    async () =>
      unwrap(
        api.orders[":orderNumber"].cancel.$post({
          param: { orderNumber },
          json: { reason, ...(note.trim() ? { note: note.trim() } : {}) },
        }),
      ),
    { successToast: text.done },
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const confirmed = await confirm({
      title: text.title,
      description: text.body,
      confirmLabel: text.action,
      cancelLabel: copy.dialogs.keep,
      tone: "danger",
      details: [
        {
          label: copy.orders.cancelReason,
          value: reasonOptions.find((item) => item.value === reason)?.label ?? "",
        },
      ],
    });
    if (!confirmed) return;
    if (await cancel.run()) {
      onDone();
      router.refresh();
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      <SelectField
        id="cancel-reason"
        label={copy.orders.cancelReason}
        options={reasonOptions}
        value={reason}
        onChange={(event) => setReason(event.target.value as SellerCancelReason)}
        error={cancel.fieldErrors.reason}
      />
      <TextareaField
        id="cancel-note"
        label={copy.orders.cancelNote}
        value={note}
        maxLength={500}
        rows={3}
        onChange={(event) => setNote(event.target.value)}
        error={cancel.fieldErrors.note}
      />
      {cancel.error && Object.keys(cancel.fieldErrors).length === 0 ? (
        <Alert variant="error">{cancel.error}</Alert>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" onClick={onDone}>
          {copy.common.cancel}
        </Button>
        <Button type="submit" variant="destructive" disabled={cancel.pending}>
          {copy.orders.cancelSellerSubmit}
        </Button>
      </div>
    </form>
  );
}

function TrackingForm({ orderNumber, current, onDone }: FormProps & { current: string }) {
  const router = useRouter();
  const [tracking, setTracking] = useState(current);
  const save = useAction(
    async () =>
      unwrap(
        api.orders[":orderNumber"].tracking.$patch({
          param: { orderNumber },
          json: { tracking_number: tracking.trim() },
        }),
      ),
    { successToast: copy.dialogs.trackingUpdated },
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await save.run()) {
      onDone();
      router.refresh();
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      <FormField
        id="tracking-edit"
        label={copy.orders.tracking}
        hint={copy.orders.editTrackingHint}
        value={tracking}
        maxLength={40}
        autoComplete="off"
        onChange={(event) => setTracking(event.target.value)}
        error={save.fieldErrors.tracking_number}
      />
      {save.error && Object.keys(save.fieldErrors).length === 0 ? (
        <Alert variant="error">{save.error}</Alert>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" onClick={onDone}>
          {copy.common.cancel}
        </Button>
        <Button type="submit" disabled={save.pending || tracking.trim() === current}>
          {copy.orders.save}
        </Button>
      </div>
    </form>
  );
}

type SheetKind = "ship" | "tracking" | "cancel" | null;

export function SellerOrderBar({ order }: { order: OrderDetail }) {
  const chat = useOrderChat(order.order_number);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const close = useCallback(() => setSheet(null), []);
  const { actions } = order;
  const canEditTracking = actions.edit_tracking && Boolean(order.tracking_number);
  const disputeHref = order.status === "disputed" && order.dispute ? `/disputes/${order.dispute.id}` : null;
  const primaryKind = actions.ship ? "ship" : canEditTracking ? "tracking" : disputeHref ? "dispute" : "chat";

  const items: OrderMenuItem[] = [];
  if (primaryKind !== "chat") {
    items.push({ key: "chat", label: copy.orders.chatBuyer, icon: MessageCircle, onSelect: chat.open });
  }
  if (actions.cancel) {
    items.push({
      key: "cancel",
      label: copy.orders.cancelSeller,
      icon: XCircle,
      danger: true,
      onSelect: () => setSheet("cancel"),
    });
  }

  const primary =
    primaryKind === "ship" ? (
      <Button size="lg" className="flex-1" onClick={() => setSheet("ship")}>
        <Truck aria-hidden="true" className="size-4" />
        {copy.orders.ship}
      </Button>
    ) : primaryKind === "tracking" ? (
      <Button size="lg" className="flex-1" onClick={() => setSheet("tracking")}>
        <PencilLine aria-hidden="true" className="size-4" />
        {copy.orders.editTracking}
      </Button>
    ) : primaryKind === "dispute" && disputeHref ? (
      <Link href={disputeHref} className={buttonVariants({ size: "lg", className: "flex-1" })}>
        <ShieldAlert aria-hidden="true" className="size-4" />
        {copy.orders.viewDispute}
      </Link>
    ) : (
      <Button size="lg" className="flex-1" disabled={chat.pending} onClick={chat.open}>
        <MessageCircle aria-hidden="true" className="size-4" />
        {copy.orders.chatBuyer}
      </Button>
    );

  return (
    <>
      <OrderBar primary={primary} items={items} />
      <Sheet open={sheet === "ship"} onClose={close} title={copy.orders.shipTitle}>
        <ShipForm orderNumber={order.order_number} deadline={order.ship_deadline_at} onDone={close} />
      </Sheet>
      <Sheet open={sheet === "tracking"} onClose={close} title={copy.orders.editTracking}>
        <TrackingForm orderNumber={order.order_number} current={order.tracking_number ?? ""} onDone={close} />
      </Sheet>
      <Sheet open={sheet === "cancel"} onClose={close} title={copy.orders.cancelSellerTitle}>
        <CancelForm orderNumber={order.order_number} onDone={close} />
      </Sheet>
    </>
  );
}
