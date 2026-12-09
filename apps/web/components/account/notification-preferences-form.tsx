"use client";

import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";

export function NotificationPreferencesForm({
  initial,
}: {
  initial: { email_offers: boolean; email_chat: boolean };
}) {
  const [emailOffers, setEmailOffers] = useState(initial.email_offers);
  const [emailChat, setEmailChat] = useState(initial.email_chat);
  const [saved, setSaved] = useState(false);
  const save = useAction(async () =>
    unwrap(
      api.users.me["notification-preferences"].$patch({
        json: { email_offers: emailOffers, email_chat: emailChat },
      }),
    ),
  );

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setSaved(false);
        if (await save.run()) setSaved(true);
      }}
    >
      <p className="text-sm text-muted-foreground">{copy.account.notificationsBody}</p>
      {saved ? <Alert variant="success">{copy.account.preferencesSaved}</Alert> : null}
      {save.error ? <Alert variant="error">{save.error}</Alert> : null}
      <Checkbox
        id="email_offers"
        label={copy.account.emailOffers}
        checked={emailOffers}
        onChange={(event) => setEmailOffers(event.target.checked)}
      />
      <Checkbox
        id="email_chat"
        label={copy.account.emailChat}
        checked={emailChat}
        onChange={(event) => setEmailChat(event.target.checked)}
      />
      <div>
        <Button type="submit" disabled={save.pending}>
          {save.pending ? copy.common.saving : copy.common.save}
        </Button>
      </div>
    </form>
  );
}
