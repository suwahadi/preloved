"use client";

import { disputeReasonLabels, disputeReasons } from "@preloved/shared";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { SelectField, TextareaField } from "@/components/ui/select-field";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";

export const DISPUTE_MAX_IMAGES = 8;

const reasonOptions = disputeReasons.map((value) => ({ value, label: disputeReasonLabels[value] }));

export function OpenDisputeForm({ orderNumber }: { orderNumber: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const submit = useAction(async () =>
    unwrap(
      api.orders[":orderNumber"].dispute.$post({
        param: { orderNumber },
        form: {
          reason: reason as (typeof disputeReasons)[number],
          description,
          ...(files.length > 0 ? { file: files } : {}),
        },
      }),
    ),
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = await submit.run();
    if (result) router.push(`/disputes/${result.data.id}`);
  }

  if (!open) {
    return (
      <Button variant="outline" onClick={() => setOpen(true)}>
        {copy.orders.openDispute}
      </Button>
    );
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4 rounded-lg border border-border p-4" noValidate>
      <h2 className="font-semibold">{copy.disputes.openTitle}</h2>
      <p className="text-sm text-muted-foreground">{copy.disputes.openBody}</p>
      <SelectField
        id="dispute-reason"
        label={copy.disputes.reason}
        placeholder={copy.disputes.chooseReason}
        options={reasonOptions}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        error={submit.fieldErrors.reason}
        required
      />
      <TextareaField
        id="dispute-description"
        label={copy.disputes.description}
        rows={5}
        maxLength={2000}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        error={submit.fieldErrors.description}
        required
      />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="dispute-photos">{copy.disputes.photos}</Label>
        <input
          id="dispute-photos"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          onChange={(event) => setFiles(Array.from(event.target.files ?? []).slice(0, DISPUTE_MAX_IMAGES))}
          className="text-sm"
        />
        <p className="text-xs text-muted-foreground">{copy.disputes.photosHint(DISPUTE_MAX_IMAGES)}</p>
        {submit.fieldErrors.file ? (
          <p className="text-sm text-destructive">{submit.fieldErrors.file}</p>
        ) : null}
      </div>
      {submit.error && Object.keys(submit.fieldErrors).length === 0 ? (
        <Alert variant="error">{submit.error}</Alert>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={submit.pending || !reason || description.trim().length < 20}>
          {copy.disputes.submit}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          {copy.common.cancel}
        </Button>
      </div>
    </form>
  );
}
