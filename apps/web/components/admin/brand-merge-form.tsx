"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { SelectField, TextareaField } from "@/components/ui/select-field";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { adminCopy } from "@/lib/copy/admin";
import { useAction } from "@/lib/hooks/use-action";

export function BrandMergeForm({
  brandId,
  targets,
}: {
  brandId: string;
  targets: ReadonlyArray<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const copy = adminCopy.brands;
  const [open, setOpen] = useState(false);
  const [targetId, setTargetId] = useState("");
  const [reason, setReason] = useState("");
  const confirm = useConfirm();
  const text = adminCopy.confirmations.merge;
  const merge = useAction(
    async () =>
      unwrap(
        api.admin.brands[":id"].merge.$post({
          param: { id: brandId },
          json: { target_id: targetId, ...(reason.trim() ? { reason: reason.trim() } : {}) },
        }),
      ),
    { successToast: (result) => `${text.done} ${copy.moved(result.data.products_moved)}` },
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!targetId) return;
    const target = targets.find((item) => item.id === targetId);
    const confirmed = await confirm({
      title: text.title,
      description: text.body,
      confirmLabel: copy.mergeSubmit,
      tone: "danger",
      typeToConfirm: text.word,
      details: target ? [{ label: copy.mergeTarget, value: target.name }] : [],
    });
    if (!confirmed) return;
    if (await merge.run()) {
      setOpen(false);
      router.refresh();
    }
  }

  if (!open) {
    return (
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        {copy.merge}
      </Button>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      className="flex w-full flex-col gap-3 rounded-md border border-border bg-muted/30 p-3 sm:w-72"
      noValidate
    >
      <SelectField
        id={`merge-target-${brandId}`}
        label={copy.mergeTarget}
        value={targetId}
        placeholder={copy.mergeTarget}
        onChange={(event) => setTargetId(event.target.value)}
        options={targets
          .filter((target) => target.id !== brandId)
          .map((target) => ({ value: target.id, label: target.name }))}
        error={merge.fieldErrors.target_id}
      />
      <TextareaField
        id={`merge-reason-${brandId}`}
        label={adminCopy.common.reasonOptional}
        rows={2}
        maxLength={500}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
      />
      {merge.error && !merge.fieldErrors.target_id ? (
        <p className="text-sm text-destructive">{merge.error}</p>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen(false)}>
          {adminCopy.common.cancel}
        </Button>
        <Button type="submit" size="sm" disabled={!targetId || merge.pending}>
          {copy.mergeSubmit}
        </Button>
      </div>
    </form>
  );
}
