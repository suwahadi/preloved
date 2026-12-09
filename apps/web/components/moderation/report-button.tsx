"use client";

import { Flag } from "lucide-react";
import { type FormEvent, useId, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { SelectField, TextareaField } from "@/components/ui/select-field";
import type { ReportTargetType } from "@/lib/api/chat-types";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";
import { cn } from "@/lib/utils";

const reasons = Object.entries(copy.report.reasons) as Array<[keyof typeof copy.report.reasons, string]>;

export function ReportButton({
  targetType,
  targetId,
  compact = false,
  className,
}: {
  targetType: ReportTargetType;
  targetId: string;
  compact?: boolean;
  className?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [reason, setReason] = useState<keyof typeof copy.report.reasons>("other");
  const [note, setNote] = useState("");
  const [sent, setSent] = useState(false);
  const submit = useAction(async () =>
    unwrap(
      api.reports.$post({
        json: { target_type: targetType, target_id: targetId, reason, ...(note.trim() ? { note } : {}) },
      }),
    ),
  );

  function open() {
    setSent(false);
    submit.reset();
    dialog.current?.showModal();
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await submit.run()) {
      setSent(true);
      setNote("");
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
        {sent ? (
          <div className="mt-4 flex flex-col gap-4">
            <Alert variant="success">{copy.report.sent}</Alert>
            <Button variant="outline" onClick={() => dialog.current?.close()}>
              {copy.report.close}
            </Button>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-4" noValidate>
            {submit.error ? <Alert variant="error">{submit.error}</Alert> : null}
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
        )}
      </dialog>
    </>
  );
}
