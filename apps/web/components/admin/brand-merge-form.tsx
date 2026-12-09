"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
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
  const [moved, setMoved] = useState<number | null>(null);
  const merge = useAction(async () =>
    unwrap(
      api.admin.brands[":id"].merge.$post({
        param: { id: brandId },
        json: { target_id: targetId, ...(reason.trim() ? { reason: reason.trim() } : {}) },
      }),
    ),
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!targetId || !window.confirm(copy.mergeConfirm)) return;
    const result = await merge.run();
    if (result) {
      setMoved(result.data.products_moved);
      setOpen(false);
      router.refresh();
    }
  }

  if (!open) {
    return (
      <span className="inline-flex flex-col gap-1">
        <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
          {copy.merge}
        </Button>
        {moved !== null ? <span className="text-xs text-muted-foreground">{copy.moved(moved)}</span> : null}
      </span>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      className="flex min-w-64 flex-col gap-2 rounded-md border border-border p-3"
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
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={!targetId || merge.pending}>
          {copy.mergeSubmit}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
          {adminCopy.common.cancel}
        </Button>
      </div>
    </form>
  );
}
