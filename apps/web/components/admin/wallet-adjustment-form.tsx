"use client";

import { formatRupiah, walletBucketLabels } from "@preloved/shared";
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

const buckets = ["pending", "available", "locked"] as const;
const directions = ["credit", "debit"] as const;
type Bucket = (typeof buckets)[number];
type Direction = (typeof directions)[number];

export function WalletAdjustmentForm({ userId }: { userId: string }) {
  const router = useRouter();
  const copy = adminCopy.users;
  const [bucket, setBucket] = useState<Bucket>("available");
  const [direction, setDirection] = useState<Direction>("credit");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [key, setKey] = useState(() => crypto.randomUUID());
  const confirm = useConfirm();
  const text = adminCopy.confirmations.adjustment;
  const adjust = useAction(
    async () =>
      unwrap(
        api.admin.wallets[":userId"].adjustments.$post({
          param: { userId },
          header: { "idempotency-key": key },
          json: { bucket, direction, amount: Number(amount), reason: reason.trim() },
        }),
      ),
    { successToast: text.done },
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const confirmed = await confirm({
      title: text.title,
      description: text.body,
      confirmLabel: copy.adjustmentSubmit,
      tone: "danger",
      typeToConfirm: text.word,
      details: [
        {
          label: adminCopy.common.amount,
          value: `${direction === "credit" ? "+" : "−"}${formatRupiah(Number(amount))}`,
        },
        { label: copy.bucket, value: walletBucketLabels[bucket] },
        { label: copy.direction, value: adminCopy.labels.direction[direction] },
        { label: adminCopy.common.reason, value: reason.trim() },
      ],
    });
    if (!confirmed) return;
    if (await adjust.run()) {
      setKey(crypto.randomUUID());
      setAmount("");
      setReason("");
      router.refresh();
    }
  }

  const amountValue = Number(amount);
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-lg border border-border p-4" noValidate>
      <p className="text-sm text-muted-foreground">{copy.adjustmentHint}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <SelectField
          id="adjust-bucket"
          label={copy.bucket}
          value={bucket}
          onChange={(event) => setBucket(event.target.value as Bucket)}
          options={buckets.map((value) => ({ value, label: walletBucketLabels[value] }))}
        />
        <SelectField
          id="adjust-direction"
          label={copy.direction}
          value={direction}
          onChange={(event) => setDirection(event.target.value as Direction)}
          options={directions.map((value) => ({ value, label: adminCopy.labels.direction[value] }))}
        />
        <FormField
          id="adjust-amount"
          label={adminCopy.common.amount}
          inputMode="numeric"
          value={amount}
          onChange={(event) => setAmount(event.target.value.replace(/\D/g, ""))}
          error={adjust.fieldErrors.amount}
        />
      </div>
      <TextareaField
        id="adjust-reason"
        label={copy.adjustmentReason}
        rows={2}
        maxLength={1000}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        error={adjust.fieldErrors.reason}
      />
      {adjust.error && Object.keys(adjust.fieldErrors).length === 0 ? (
        <Alert variant="error">{adjust.error}</Alert>
      ) : null}
      <Button
        type="submit"
        className="self-start"
        disabled={adjust.pending || !(amountValue > 0) || reason.trim().length < 10}
      >
        {copy.adjustmentSubmit}
      </Button>
    </form>
  );
}
