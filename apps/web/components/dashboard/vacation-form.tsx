"use client";

import { formatDateWib } from "@preloved/shared";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";

function wibDate(iso: string | null): string {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date(iso));
}

export function VacationForm({
  startsAt,
  endsAt,
  active,
  today,
}: {
  startsAt: string | null;
  endsAt: string | null;
  active: boolean;
  today: string;
}) {
  const router = useRouter();
  const [start, setStart] = useState(wibDate(startsAt) || today);
  const [end, setEnd] = useState(wibDate(endsAt));
  const [message, setMessage] = useState<string | null>(null);
  const save = useAction(async (enable: boolean) =>
    unwrap(
      api.users.me.vacation.$patch({
        json: enable
          ? { starts_at: `${start}T00:00:00+07:00`, ends_at: `${end}T23:59:59+07:00` }
          : { starts_at: null, ends_at: null },
      }),
    ),
  );

  async function submit(enable: boolean) {
    setMessage(null);
    if (await save.run(enable)) {
      setMessage(enable ? copy.vacation.saved : copy.vacation.stopped);
      if (!enable) setEnd("");
      router.refresh();
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit(true);
  }

  const errors = save.fieldErrors;
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <p className="text-sm text-muted-foreground">{copy.vacation.body}</p>
      {active && endsAt ? <Alert variant="info">{copy.vacation.active(formatDateWib(endsAt))}</Alert> : null}
      {message ? <Alert variant="success">{message}</Alert> : null}
      {save.error && !errors.starts_at && !errors.ends_at ? (
        <Alert variant="error">{save.error}</Alert>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="vacation-start"
          type="date"
          label={copy.vacation.startsAt}
          value={start}
          min={today}
          onChange={(event) => setStart(event.target.value)}
          error={errors.starts_at}
        />
        <FormField
          id="vacation-end"
          type="date"
          label={copy.vacation.endsAt}
          value={end}
          min={start || today}
          onChange={(event) => setEnd(event.target.value)}
          error={errors.ends_at}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={save.pending || !start || !end}>
          {save.pending ? copy.common.saving : copy.vacation.save}
        </Button>
        {startsAt ? (
          <Button variant="outline" disabled={save.pending} onClick={() => submit(false)}>
            {copy.vacation.stop}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
