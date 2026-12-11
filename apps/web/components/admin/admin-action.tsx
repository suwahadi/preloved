"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { type ConfirmTone, useConfirm } from "@/components/ui/confirm-dialog";
import { TextareaField } from "@/components/ui/select-field";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { adminCopy } from "@/lib/copy/admin";
import { useAction } from "@/lib/hooks/use-action";

type ReasonRule = { min: number } | "optional" | "none";
type Definition = {
  reason: ReasonRule;
  tone?: ConfirmTone;
  run: (id: string, reason: string) => Promise<unknown>;
};

function optional(reason: string): { reason?: string } {
  return reason ? { reason } : {};
}

const definitions = {
  "withdrawal.process": {
    reason: "optional",
    run: (id, reason) =>
      unwrap(api.admin.withdrawals[":id"].process.$post({ param: { id }, json: optional(reason) })),
  },
  "withdrawal.reject": {
    reason: { min: 3 },
    tone: "danger",
    run: (id, reason) =>
      unwrap(api.admin.withdrawals[":id"].reject.$post({ param: { id }, json: { reason } })),
  },
  "bank.verify": {
    reason: "optional",
    run: (id, reason) =>
      unwrap(api.admin["bank-accounts"][":id"].verify.$post({ param: { id }, json: optional(reason) })),
  },
  "product.approve": {
    reason: "optional",
    run: (id, reason) =>
      unwrap(api.admin.products[":id"].approve.$post({ param: { id }, json: optional(reason) })),
  },
  "product.reject": {
    reason: { min: 5 },
    tone: "danger",
    run: (id, reason) => unwrap(api.admin.products[":id"].reject.$post({ param: { id }, json: { reason } })),
  },
  "brand.approve": {
    reason: "optional",
    run: (id, reason) =>
      unwrap(api.admin.brands[":id"].approve.$post({ param: { id }, json: optional(reason) })),
  },
  "user.suspend": {
    reason: { min: 5 },
    tone: "danger",
    run: (id, reason) => unwrap(api.admin.users[":id"].suspend.$post({ param: { id }, json: { reason } })),
  },
  "user.unsuspend": {
    reason: "optional",
    run: (id, reason) =>
      unwrap(api.admin.users[":id"].unsuspend.$post({ param: { id }, json: optional(reason) })),
  },
  "user.verifyEmail": {
    reason: "none",
    run: (id) => unwrap(api.admin.users[":id"]["verify-email"].$post({ param: { id } })),
  },
  "review.hide": {
    reason: { min: 5 },
    tone: "danger",
    run: (id, reason) => unwrap(api.admin.reviews[":id"].hide.$post({ param: { id }, json: { reason } })),
  },
  "review.unhide": {
    reason: { min: 5 },
    run: (id, reason) => unwrap(api.admin.reviews[":id"].unhide.$post({ param: { id }, json: { reason } })),
  },
  "report.actioned": {
    reason: { min: 3 },
    run: (id, note) =>
      unwrap(api.admin.reports[":id"].resolve.$post({ param: { id }, json: { status: "actioned", note } })),
  },
  "report.dismissed": {
    reason: { min: 3 },
    run: (id, note) =>
      unwrap(api.admin.reports[":id"].resolve.$post({ param: { id }, json: { status: "dismissed", note } })),
  },
  "keyword.activate": {
    reason: "none",
    run: (id) =>
      unwrap(api.admin["blocked-keywords"][":id"].$patch({ param: { id }, json: { is_active: true } })),
  },
  "keyword.deactivate": {
    reason: "none",
    run: (id) =>
      unwrap(api.admin["blocked-keywords"][":id"].$patch({ param: { id }, json: { is_active: false } })),
  },
  "keyword.delete": {
    reason: "none",
    tone: "danger",
    run: (id) => unwrap(api.admin["blocked-keywords"][":id"].$delete({ param: { id } })),
  },
  "reconciliation.run": {
    reason: "none",
    run: () => unwrap(api.admin["reconciliation-runs"].$post()),
  },
} satisfies Record<string, Definition>;

export type AdminActionKind = keyof typeof definitions;

export function AdminAction({
  kind,
  id = "",
  label,
  variant = "outline",
}: {
  kind: AdminActionKind;
  id?: string;
  label: string;
  variant?: "default" | "outline" | "ghost" | "destructive";
}) {
  const router = useRouter();
  const confirm = useConfirm();
  const definition: Definition = definitions[kind];
  const text = adminCopy.actions[kind];
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const action = useAction(async () => definition.run(id, reason.trim()), {
    successToast: text.success,
    errorToast: definition.reason === "none",
  });
  const rule = definition.reason;
  const min = typeof rule === "object" ? rule.min : 0;
  const triggerVariant = variant === "destructive" ? "destructive-outline" : variant;

  async function execute() {
    const confirmed = await confirm({
      title: text.title,
      description: text.description,
      confirmLabel: label,
      tone: definition.tone ?? "primary",
      ...(reason.trim() ? { details: [{ label: adminCopy.common.reason, value: reason.trim() }] } : {}),
    });
    if (!confirmed) return;
    if (await action.run()) {
      setOpen(false);
      setReason("");
      router.refresh();
    }
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await execute();
  }

  if (rule === "none") {
    return (
      <Button size="sm" variant={triggerVariant} disabled={action.pending} onClick={execute}>
        {label}
      </Button>
    );
  }

  if (!open) {
    return (
      <Button size="sm" variant={triggerVariant} onClick={() => setOpen(true)}>
        {label}
      </Button>
    );
  }

  const fieldId = `reason-${kind}-${id}`;
  return (
    <form
      onSubmit={onSubmit}
      className="flex w-full min-w-0 flex-col gap-2 rounded-md border border-border p-3 sm:min-w-64"
      noValidate
    >
      <TextareaField
        id={fieldId}
        label={min > 0 ? adminCopy.common.reasonRequired(min) : adminCopy.common.reasonOptional}
        rows={2}
        maxLength={1000}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        error={action.fieldErrors.reason ?? action.fieldErrors.note}
      />
      {action.error && !action.fieldErrors.reason && !action.fieldErrors.note ? (
        <Alert variant="error">{action.error}</Alert>
      ) : null}
      <div className="flex gap-2">
        <Button
          type="submit"
          size="sm"
          variant={variant === "outline" ? "default" : variant}
          disabled={action.pending || reason.trim().length < min}
        >
          {label}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => setOpen(false)}>
          {adminCopy.common.cancel}
        </Button>
      </div>
    </form>
  );
}
