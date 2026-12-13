"use client";

import { Flag } from "lucide-react";
import { type FormEvent, type Ref, useId, useImperativeHandle, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SelectField, TextareaField } from "@/components/ui/select-field";
import { useToast } from "@/components/ui/toast";
import type { ReportTargetType } from "@/lib/api/chat-types";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";
import { cn } from "@/lib/utils";

const reasons = Object.entries(copy.report.reasons) as Array<[keyof typeof copy.report.reasons, string]>;

export type ReportDialogHandle = { open: () => void };

export function ReportButton({
  targetType,
  targetId,
  compact = false,
  className,
  ref,
}: {
  targetType: ReportTargetType;
  targetId: string;
  compact?: boolean;
  className?: string;
  ref?: Ref<ReportDialogHandle>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [reason, setReason] = useState<keyof typeof copy.report.reasons>("other");
  const [note, setNote] = useState("");
  const toast = useToast();
  const submit = useAction(async () =>
    unwrap(
      api.reports.$post({
        json: { target_type: targetType, target_id: targetId, reason, ...(note.trim() ? { note } : {}) },
      }),
    ),
  );

  function open() {
    submit.reset();
    dialog.current?.showModal();
  }

  useImperativeHandle(ref, () => ({ open }));

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await submit.run()) {
      setNote("");
      dialog.current?.close();
      toast.success(copy.report.sent);
    }
  }

  const label = copy.report.targets[targetType];
  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-label={compact ? label : undefined}
        className={cn(
          "inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive",
          !compact && "min-h-10 gap-1.5 text-sm",
          className,
        )}
      >
        <Flag aria-hidden="true" className="size-3.5" />
        {compact ? null : label}
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={`${id}-title`}
        className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-lg border border-border bg-background p-5 text-foreground backdrop:bg-black/40"
      >
        <h2 id={`${id}-title`} className="text-lg font-semibold">
          {label}
        </h2>
        <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-4" noValidate>
          {submit.error && !submit.fieldErrors.note ? <Alert variant="error">{submit.error}</Alert> : null}
          <SelectField
            id={`${id}-reason`}
            label={copy.report.reason}
            value={reason}
            options={reasons.map(([value, text]) => ({ value, label: text }))}
            onChange={(event) => setReason(event.target.value as keyof typeof copy.report.reasons)}
          />
          <TextareaField
            id={`${id}-note`}
            label={copy.report.note}
            value={note}
            maxLength={1000}
            rows={3}
            onChange={(event) => setNote(event.target.value)}
            error={submit.fieldErrors.note}
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => dialog.current?.close()}>
              {copy.offer.cancel}
            </Button>
            <Button type="submit" disabled={submit.pending}>
              {copy.report.submit}
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
