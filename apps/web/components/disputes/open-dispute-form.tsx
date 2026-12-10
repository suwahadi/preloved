"use client";

import { disputeReasonLabels, disputeReasons } from "@preloved/shared";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SelectField, TextareaField } from "@/components/ui/select-field";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";
import { useImageSelection } from "@/lib/hooks/use-image-selection";
import { progressFetch } from "@/lib/upload";
import { BatchProgress, ImageAttachField } from "../upload/upload-ui";

export const DISPUTE_MAX_IMAGES = 8;

const reasonOptions = disputeReasons.map((value) => ({ value, label: disputeReasonLabels[value] }));

export function OpenDisputeForm({ orderNumber, onCancel }: { orderNumber: string; onCancel?: () => void }) {
  const router = useRouter();
  const embedded = Boolean(onCancel);
  const [open, setOpen] = useState(embedded);
  const [reason, setReason] = useState("");
  const [description, setDescription] = useState("");
  const photos = useImageSelection(DISPUTE_MAX_IMAGES);
  const [percent, setPercent] = useState<number | null>(null);
  const files = photos.items.map((item) => item.file);
  const submit = useAction(async () =>
    unwrap(
      api.orders[":orderNumber"].dispute.$post(
        {
          param: { orderNumber },
          form: {
            reason: reason as (typeof disputeReasons)[number],
            description,
            ...(files.length > 0 ? { file: files } : {}),
          },
        },
        files.length > 0 ? { fetch: progressFetch(setPercent) } : {},
      ),
    ),
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (files.length > 0) setPercent(0);
    const result = await submit.run();
    setPercent(null);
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
    <form
      onSubmit={onSubmit}
      className={embedded ? "flex flex-col gap-4" : "flex flex-col gap-4 rounded-lg border border-border p-4"}
      noValidate
    >
      {embedded ? null : <h2 className="font-semibold">{copy.disputes.openTitle}</h2>}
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
      <ImageAttachField
        id="dispute-photos"
        label={copy.disputes.photos}
        hint={copy.disputes.photosHint(DISPUTE_MAX_IMAGES)}
        selection={photos}
        max={DISPUTE_MAX_IMAGES}
        disabled={submit.pending}
        error={submit.fieldErrors.file}
      />
      <BatchProgress percent={percent} label={copy.disputes.photos} />
      {submit.error && Object.keys(submit.fieldErrors).length === 0 ? (
        <Alert variant="error">{submit.error}</Alert>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" onClick={() => (onCancel ? onCancel() : setOpen(false))}>
          {copy.common.cancel}
        </Button>
        <Button
          type="submit"
          disabled={submit.pending || photos.preparing || !reason || description.trim().length < 20}
        >
          {copy.disputes.submit}
        </Button>
      </div>
    </form>
  );
}
