"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useMemo, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PlatformSettings } from "@/lib/api/admin";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { adminCopy } from "@/lib/copy/admin";
import { useAction } from "@/lib/hooks/use-action";
import { cn } from "@/lib/utils";

type SettingKey = keyof PlatformSettings;
type Unit = keyof typeof adminCopy.settings.units;
type GroupKey = keyof typeof adminCopy.settings.groups;
type FieldSpec = { key: SettingKey; unit: Unit; nullable?: boolean };

const groups: ReadonlyArray<{ key: GroupKey; fields: readonly FieldSpec[] }> = [
  {
    key: "fee",
    fields: [
      { key: "platform_fee_percent", unit: "percent" },
      { key: "platform_fee_flat_idr", unit: "rupiah" },
      { key: "platform_fee_max_idr", unit: "rupiah", nullable: true },
    ],
  },
  {
    key: "order",
    fields: [
      { key: "payment_expiry_minutes", unit: "minutes" },
      { key: "ship_deadline_days", unit: "days" },
      { key: "auto_complete_days", unit: "days" },
    ],
  },
  {
    key: "offer",
    fields: [
      { key: "offer_expiry_hours", unit: "hours" },
      { key: "accepted_offer_valid_hours", unit: "hours" },
      { key: "min_offer_percent", unit: "percent" },
      { key: "max_counter_rounds", unit: "times" },
    ],
  },
  {
    key: "withdrawal",
    fields: [
      { key: "min_withdrawal_idr", unit: "rupiah" },
      { key: "withdrawal_admin_fee_idr", unit: "rupiah" },
      { key: "max_daily_withdrawal_idr", unit: "rupiah", nullable: true },
      { key: "bank_account_cooldown_hours", unit: "hours" },
    ],
  },
  {
    key: "dispute",
    fields: [
      { key: "dispute_seller_response_hours", unit: "hours" },
      { key: "dispute_return_ship_days", unit: "days" },
      { key: "dispute_return_confirm_days", unit: "days" },
    ],
  },
  {
    key: "other",
    fields: [
      { key: "review_window_days", unit: "days" },
      { key: "sold_product_index_days", unit: "days" },
      { key: "chat_digest_delay_minutes", unit: "minutes" },
    ],
  },
];

const allFields = groups.flatMap((group) => group.fields);
const thousands = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

function toText(value: number | null): string {
  return value === null ? "" : String(value);
}

function sanitize(raw: string, unit: Unit): string {
  if (unit === "percent") return raw.replace(",", ".").replace(/[^\d.]/g, "");
  return raw.replace(/\D/g, "");
}

function display(value: string, unit: Unit): string {
  if (unit !== "rupiah" || value === "") return value;
  return thousands.format(Number(value));
}

function withUnit(value: string, field: FieldSpec): string {
  const shown = display(value.trim(), field.unit);
  if (field.unit === "rupiah") return `${adminCopy.settings.units.rupiah} ${shown}`;
  if (field.unit === "percent") return `${shown}${adminCopy.settings.units.percent}`;
  return `${shown} ${adminCopy.settings.units[field.unit]}`;
}

function parse(value: string, field: FieldSpec): number | null {
  const trimmed = value.trim();
  if (trimmed === "" && field.nullable) return null;
  return Number(trimmed);
}

function initialDraft(settings: PlatformSettings): Record<SettingKey, string> {
  return Object.fromEntries(allFields.map((field) => [field.key, toText(settings[field.key])])) as Record<
    SettingKey,
    string
  >;
}

export function SettingsForm({ settings }: { settings: PlatformSettings }) {
  const router = useRouter();
  const confirm = useConfirm();
  const copy = adminCopy.settings;
  const [draft, setDraft] = useState(() => initialDraft(settings));
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const changes = useMemo(() => {
    const result: Partial<Record<SettingKey, number | null>> = {};
    for (const field of allFields) {
      const next = parse(draft[field.key], field);
      if (next !== settings[field.key]) result[field.key] = next;
    }
    return result as Partial<PlatformSettings>;
  }, [draft, settings]);
  const changeCount = Object.keys(changes).length;

  const save = useAction(
    async (values: Partial<PlatformSettings>) =>
      unwrap(
        api.admin.settings.$patch({ json: { values, ...(reason.trim() ? { reason: reason.trim() } : {}) } }),
      ),
    { successToast: copy.savedToast },
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (changeCount === 0) {
      setNotice(copy.noChanges);
      return;
    }
    const confirmed = await confirm({
      title: copy.confirmTitle,
      description: copy.confirmBody,
      confirmLabel: adminCopy.common.save,
      tone: "primary",
      details: allFields
        .filter((field) => field.key in changes)
        .map((field) => ({
          label: copy.fields[field.key].label,
          value: draft[field.key].trim() === "" ? copy.unlimited : withUnit(draft[field.key], field),
        })),
    });
    if (!confirmed) return;
    setNotice(null);
    if (await save.run(changes)) {
      setReason("");
      router.refresh();
    }
  }

  function reset() {
    setDraft(initialDraft(settings));
    setReason("");
    setNotice(null);
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
      <p className="text-sm text-muted-foreground">{copy.hint}</p>
      {groups.map((group) => {
        const groupCopy = copy.groups[group.key];
        const headingId = `settings-group-${group.key}`;
        return (
          <section
            key={group.key}
            aria-labelledby={headingId}
            className="rounded-lg border border-border bg-background p-4 sm:p-5"
          >
            <h2 id={headingId} className="text-base font-semibold">
              {groupCopy.title}
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">{groupCopy.body}</p>
            <div className="mt-4 grid gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
              {group.fields.map((field) => (
                <SettingField
                  key={field.key}
                  field={field}
                  value={draft[field.key]}
                  changed={field.key in changes}
                  error={save.fieldErrors[`values.${field.key}`]}
                  onChange={(value) => setDraft((current) => ({ ...current, [field.key]: value }))}
                />
              ))}
            </div>
          </section>
        );
      })}
      {save.error ? <Alert variant="error">{save.error}</Alert> : null}
      {notice ? <Alert variant="info">{notice}</Alert> : null}
      <div className="sticky bottom-0 z-10 -mx-4 border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:bottom-4 sm:mx-0 sm:rounded-lg sm:border sm:px-4 sm:shadow-md">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <p
            aria-live="polite"
            className={cn(
              "text-sm sm:w-48 sm:shrink-0",
              changeCount > 0 ? "font-medium text-primary" : "text-muted-foreground",
            )}
          >
            {copy.changeCount(changeCount)}
          </p>
          <label htmlFor="setting-reason" className="sr-only">
            {adminCopy.common.reasonOptional}
          </label>
          <Input
            id="setting-reason"
            maxLength={500}
            value={reason}
            placeholder={copy.reasonPlaceholder}
            onChange={(event) => setReason(event.target.value)}
            className={cn("sm:flex-1", changeCount === 0 && "max-sm:hidden")}
          />
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              className="flex-1 sm:flex-none"
              disabled={changeCount === 0 || save.pending}
              onClick={reset}
            >
              {copy.reset}
            </Button>
            <Button
              type="submit"
              className="flex-1 sm:flex-none"
              disabled={changeCount === 0 || save.pending}
            >
              {adminCopy.common.save}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}

function SettingField({
  field,
  value,
  changed,
  error,
  onChange,
}: {
  field: FieldSpec;
  value: string;
  changed: boolean;
  error: string | undefined;
  onChange: (value: string) => void;
}) {
  const copy = adminCopy.settings;
  const fieldCopy = copy.fields[field.key];
  const id = `setting-${field.key}`;
  const unitLabel = copy.units[field.unit];
  const isPrefix = field.unit === "rupiah";
  const help = field.nullable ? `${fieldCopy.help} ${copy.nullableHint}` : fieldCopy.help;
  const describedBy = [`${id}-help`, error ? `${id}-error` : null].filter(Boolean).join(" ");
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id}>
          {fieldCopy.label}
          <span className="sr-only"> ({unitLabel})</span>
        </Label>
        {changed ? <span className="text-xs font-medium text-primary">{copy.changed}</span> : null}
      </div>
      <div className="relative">
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-y-0 flex items-center text-sm text-muted-foreground",
            isPrefix ? "left-3" : "right-3",
          )}
        >
          {unitLabel}
        </span>
        <Input
          id={id}
          inputMode={field.unit === "percent" ? "decimal" : "numeric"}
          value={display(value, field.unit)}
          onChange={(event) => onChange(sanitize(event.target.value, field.unit))}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn("tabular-nums", isPrefix ? "pl-10" : "pr-16", changed && "border-primary")}
        />
      </div>
      <p id={`${id}-help`} className="text-xs text-muted-foreground">
        {help}
      </p>
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
