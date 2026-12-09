"use client";

import {
  type CourierCode,
  courierCodes,
  courierLabels,
  formatDateTimeWib,
  type SellerCancelReason,
  sellerCancelReasonLabels,
  sellerCancelReasons,
} from "@preloved/shared";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { FormField } from "@/components/ui/form-field";
import { SelectField, TextareaField } from "@/components/ui/select-field";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { OrderDetail } from "@/lib/api/order-types";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";

const courierOptions = courierCodes.map((code) => ({ value: code, label: courierLabels[code] }));
const reasonOptions = sellerCancelReasons.map((reason) => ({
  value: reason,
  label: sellerCancelReasonLabels[reason],
}));

function ShipForm({ orderNumber, deadline }: { orderNumber: string; deadline: string | null }) {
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
    if (await ship.run()) router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-lg border border-border p-4" noValidate>
      <h2 className="text-lg font-semibold">{copy.orders.shipTitle}</h2>
      {deadline ? (
        <p className="text-sm text-muted-foreground">{copy.orders.shipBefore(formatDateTimeWib(deadline))}</p>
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
      <Button type="submit" disabled={ship.pending} className="self-start">
        {copy.orders.ship}
      </Button>
    </form>
  );
}

function CancelForm({ orderNumber }: { orderNumber: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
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
    if (await cancel.run()) router.refresh();
  }

  if (!open) {
    return (
      <Button variant="ghost" className="self-start" onClick={() => setOpen(true)}>
        {copy.orders.cancelSeller}
      </Button>
    );
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-lg border border-border p-4" noValidate>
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
      <div className="flex gap-2">
        <Button type="submit" variant="destructive" disabled={cancel.pending}>
          {copy.orders.cancelSeller}
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          {copy.common.cancel}
        </Button>
      </div>
    </form>
  );
}

function TrackingForm({ orderNumber, current }: { orderNumber: string; current: string }) {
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
    if (await save.run()) router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-lg border border-border p-4" noValidate>
      <FormField
        id="tracking-edit"
        label={copy.orders.editTracking}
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
      <Button
        type="submit"
        variant="outline"
        disabled={save.pending || tracking.trim() === current}
        className="self-start"
      >
        {copy.orders.save}
      </Button>
    </form>
  );
}

export function SellerActions({ order }: { order: OrderDetail }) {
  const { actions } = order;
  if (!actions.ship && !actions.cancel && !actions.edit_tracking) return null;
  return (
    <div className="flex flex-col gap-4">
      {actions.ship ? <ShipForm orderNumber={order.order_number} deadline={order.ship_deadline_at} /> : null}
      {actions.edit_tracking && order.tracking_number ? (
        <TrackingForm orderNumber={order.order_number} current={order.tracking_number} />
      ) : null}
      {actions.cancel ? <CancelForm orderNumber={order.order_number} /> : null}
    </div>
  );
}
