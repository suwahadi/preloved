"use client";

import { type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { SelectField } from "@/components/ui/select-field";
import { api } from "@/lib/api/client";
import { errorFromResponse, networkError } from "@/lib/api/errors";
import { adminCopy } from "@/lib/copy/admin";
import { useAction } from "@/lib/hooks/use-action";

const types = ["orders", "ledger", "withdrawals"] as const;
type ExportType = (typeof types)[number];

export function ExportForm({ defaultFrom, defaultTo }: { defaultFrom: string; defaultTo: string }) {
  const copy = adminCopy.exports;
  const [type, setType] = useState<ExportType>("orders");
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const download = useAction(async () => {
    let response: Response;
    try {
      response = (await api.admin.exports[":type"].$get({
        param: { type },
        query: { from, to },
      })) as unknown as Response;
    } catch {
      throw networkError();
    }
    if (!response.ok) throw await errorFromResponse(response);
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${type}_${from}_${to}.csv`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    return true;
  });

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await download.run();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-lg border border-border p-4" noValidate>
      <div className="grid gap-3 sm:grid-cols-3">
        <SelectField
          id="export-type"
          label={copy.type}
          value={type}
          onChange={(event) => setType(event.target.value as ExportType)}
          options={types.map((value) => ({ value, label: adminCopy.labels.exportType[value] }))}
        />
        <FormField
          id="export-from"
          type="date"
          label={copy.from}
          value={from}
          onChange={(event) => setFrom(event.target.value)}
          error={download.fieldErrors.from}
        />
        <FormField
          id="export-to"
          type="date"
          label={copy.to}
          value={to}
          onChange={(event) => setTo(event.target.value)}
          error={download.fieldErrors.to}
        />
      </div>
      <p className="text-xs text-muted-foreground">{copy.hint}</p>
      {download.error && Object.keys(download.fieldErrors).length === 0 ? (
        <Alert variant="error">{download.error}</Alert>
      ) : null}
      <Button
        type="submit"
        className="w-full sm:w-auto sm:self-start"
        disabled={download.pending || !from || !to}
      >
        {copy.download}
      </Button>
    </form>
  );
}
