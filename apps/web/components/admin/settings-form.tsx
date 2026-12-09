"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import type { PlatformSettings } from "@/lib/api/admin";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { adminCopy } from "@/lib/copy/admin";
import { useAction } from "@/lib/hooks/use-action";

type SettingKey = keyof PlatformSettings;

const nullableKeys = new Set<SettingKey>(["platform_fee_max_idr", "max_daily_withdrawal_idr"]);

function toText(value: number | null): string {
  return value === null ? "" : String(value);
}

export function SettingsForm({ settings }: { settings: PlatformSettings }) {
  const router = useRouter();
  const copy = adminCopy.settings;
  const keys = Object.keys(copy.fields) as SettingKey[];
  const [draft, setDraft] = useState<Record<SettingKey, string>>(
    () => Object.fromEntries(keys.map((key) => [key, toText(settings[key])])) as Record<SettingKey, string>,
  );
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  function changes(): Partial<PlatformSettings> {
    const result: Record<string, number | null> = {};
    for (const key of keys) {
      const raw = draft[key].trim();
      const next = raw === "" && nullableKeys.has(key) ? null : Number(raw);
      if (next !== settings[key]) result[key] = next;
    }
    return result as Partial<PlatformSettings>;
  }

  const save = useAction(async (values: Partial<PlatformSettings>) =>
    unwrap(
      api.admin.settings.$patch({ json: { values, ...(reason.trim() ? { reason: reason.trim() } : {}) } }),
    ),
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = changes();
    if (Object.keys(values).length === 0) {
      setNotice(copy.noChanges);
      return;
    }
    if (!window.confirm(adminCopy.common.confirm)) return;
    setNotice(null);
    if (await save.run(values)) {
      setReason("");
      setNotice(adminCopy.common.saved);
      router.refresh();
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <p className="text-sm text-muted-foreground">{copy.hint}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {keys.map((key) => (
          <FormField
            key={key}
            id={`setting-${key}`}
            label={copy.fields[key]}
            inputMode={key === "platform_fee_percent" ? "decimal" : "numeric"}
            value={draft[key]}
            onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))}
            error={save.fieldErrors[`values.${key}`]}
            {...(nullableKeys.has(key) ? { hint: copy.nullableHint } : {})}
          />
        ))}
      </div>
      <FormField
        id="setting-reason"
        label={adminCopy.common.reasonOptional}
        maxLength={500}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
      />
      {save.error ? <Alert variant="error">{save.error}</Alert> : null}
      {notice ? <Alert variant="info">{notice}</Alert> : null}
      <Button type="submit" className="self-start" disabled={save.pending}>
        {adminCopy.common.save}
      </Button>
    </form>
  );
}
