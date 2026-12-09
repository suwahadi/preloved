"use client";

import { disputeResolutionLabels, formatRupiah } from "@preloved/shared";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { FormField } from "@/components/ui/form-field";
import { SelectField, TextareaField } from "@/components/ui/select-field";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { adminCopy } from "@/lib/copy/admin";
import { useAction } from "@/lib/hooks/use-action";

const resolutions = ["release_to_seller", "refund_full", "refund_after_return", "refund_partial"] as const;
type Resolution = (typeof resolutions)[number];

export function DisputeResolveForm({
  disputeId,
  partialRefundMax,
  awaitingReturn,
}: {
  disputeId: string;
  partialRefundMax: number;
  awaitingReturn: boolean;
}) {
  const router = useRouter();
  const options = resolutions.filter((value) => !(awaitingReturn && value === "refund_after_return"));
  const [resolution, setResolution] = useState<Resolution>(options[0] ?? "release_to_seller");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const copy = adminCopy.disputes;
  const confirmText = adminCopy.confirmations.dispute;
  const confirm = useConfirm();
  const resolve = useAction(
    async () =>
      unwrap(
        api.admin.disputes[":id"].resolve.$post({
          param: { id: disputeId },
          json: {
            resolution,
            note: note.trim(),
            ...(resolution === "refund_partial" ? { refund_amount: Number(amount) } : {}),
          },
        }),
      ),
    { successToast: confirmText.done },
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const confirmed = await confirm({
      title: confirmText.title,
      description: confirmText.body,
      confirmLabel: copy.resolve,
      tone: "danger",
      typeToConfirm: confirmText.word,
      details: [
        { label: copy.resolution, value: disputeResolutionLabels[resolution] },
        ...(resolution === "refund_partial"
          ? [{ label: copy.refundAmount, value: formatRupiah(Number(amount)) }]
          : []),
      ],
    });
    if (!confirmed) return;
    if (await resolve.run()) router.refresh();
  }

  const partial = resolution === "refund_partial";
  const amountValue = Number(amount);
  const amountValid =
    !partial || (Number.isInteger(amountValue) && amountValue > 0 && amountValue < partialRefundMax);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-lg border border-border p-4" noValidate>
      <h2 className="font-semibold">{copy.resolve}</h2>
      <SelectField
        id="dispute-resolution"
        label={copy.resolution}
        value={resolution}
        onChange={(event) => setResolution(event.target.value as Resolution)}
        options={options.map((value) => ({ value, label: disputeResolutionLabels[value] }))}
        error={resolve.fieldErrors.resolution}
      />
      {partial ? (
        <FormField
          id="dispute-refund"
          label={copy.refundAmount}
          inputMode="numeric"
          value={amount}
          onChange={(event) => setAmount(event.target.value.replace(/\D/g, ""))}
          hint={copy.refundHint(formatRupiah(partialRefundMax))}
          error={resolve.fieldErrors.refund_amount}
        />
      ) : null}
      <TextareaField
        id="dispute-note"
        label={copy.note}
        rows={3}
        maxLength={2000}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        error={resolve.fieldErrors.note}
      />
      {resolve.error && Object.keys(resolve.fieldErrors).length === 0 ? (
        <Alert variant="error">{resolve.error}</Alert>
      ) : null}
      <Button
        type="submit"
        className="self-start"
        disabled={resolve.pending || note.trim().length < 10 || !amountValid}
      >
        {copy.submit}
      </Button>
    </form>
  );
}
