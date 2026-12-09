"use client";

import { type CourierCode, courierCodes, courierLabels } from "@preloved/shared";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { type ConfirmOptions, useConfirm } from "@/components/ui/confirm-dialog";
import { FormField } from "@/components/ui/form-field";
import { SelectField } from "@/components/ui/select-field";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { DisputeDetail } from "@/lib/api/finance";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";

const courierOptions = courierCodes.map((code) => ({ value: code, label: courierLabels[code] }));

function ReturnShipmentForm({ disputeId, onDone }: { disputeId: string; onDone: () => void }) {
  const [courier, setCourier] = useState<CourierCode>("jne");
  const [courierName, setCourierName] = useState("");
  const [tracking, setTracking] = useState("");
  const save = useAction(
    async () =>
      unwrap(
        api.disputes[":id"]["return-shipment"].$post({
          param: { id: disputeId },
          json: {
            courier_code: courier,
            tracking_number: tracking.trim(),
            ...(courier === "other" ? { courier_name: courierName.trim() } : {}),
          },
        }),
      ),
    { successToast: copy.dialogs.returnShipped },
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await save.run()) onDone();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-lg border border-border p-4" noValidate>
      <h2 className="font-semibold">{copy.disputes.returnTitle}</h2>
      <SelectField
        id="return-courier"
        label={copy.orders.courier}
        options={courierOptions}
        value={courier}
        onChange={(event) => setCourier(event.target.value as CourierCode)}
        error={save.fieldErrors.courier_code}
      />
      {courier === "other" ? (
        <FormField
          id="return-courier-name"
          label={copy.orders.courierName}
          value={courierName}
          onChange={(event) => setCourierName(event.target.value)}
          error={save.fieldErrors.courier_name}
        />
      ) : null}
      <FormField
        id="return-tracking"
        label={copy.orders.tracking}
        value={tracking}
        onChange={(event) => setTracking(event.target.value)}
        error={save.fieldErrors.tracking_number}
        required
      />
      {save.error && Object.keys(save.fieldErrors).length === 0 ? (
        <Alert variant="error">{save.error}</Alert>
      ) : null}
      <Button type="submit" className="self-start" disabled={save.pending || tracking.trim().length < 5}>
        {copy.disputes.returnSubmit}
      </Button>
    </form>
  );
}

export function DisputeActions({ dispute }: { dispute: DisputeDetail }) {
  const router = useRouter();
  const param = { id: dispute.id };
  const confirm = useConfirm();
  const dialogs = copy.dialogs;
  const withdraw = useAction(async () => unwrap(api.disputes[":id"].withdraw.$post({ param })), {
    successToast: dialogs.withdrawDispute.done,
    errorToast: true,
  });
  const received = useAction(async () => unwrap(api.disputes[":id"]["return-received"].$post({ param })), {
    successToast: dialogs.returnReceived.done,
    errorToast: true,
  });

  async function run(action: { run: () => Promise<unknown> }, options: ConfirmOptions) {
    if (!(await confirm(options))) return;
    if (await action.run()) router.refresh();
  }

  const { actions } = dispute;
  if (!actions.withdraw && !actions.return_shipment && !actions.return_received) return null;
  return (
    <div className="flex flex-col gap-3">
      {actions.return_shipment ? (
        <ReturnShipmentForm disputeId={dispute.id} onDone={() => router.refresh()} />
      ) : null}
      <div className="flex flex-wrap gap-2">
        {actions.return_received ? (
          <Button
            disabled={received.pending}
            onClick={() =>
              run(received, {
                title: dialogs.returnReceived.title,
                description: dialogs.returnReceived.body,
                confirmLabel: dialogs.returnReceived.action,
                tone: "primary",
              })
            }
          >
            {copy.disputes.returnReceived}
          </Button>
        ) : null}
        {actions.withdraw ? (
          <Button
            variant="ghost"
            disabled={withdraw.pending}
            onClick={() =>
              run(withdraw, {
                title: dialogs.withdrawDispute.title,
                description: dialogs.withdrawDispute.body,
                confirmLabel: dialogs.withdrawDispute.action,
                cancelLabel: dialogs.keep,
                tone: "danger",
              })
            }
          >
            {copy.disputes.withdraw}
          </Button>
        ) : null}
      </div>
    </div>
  );
}
