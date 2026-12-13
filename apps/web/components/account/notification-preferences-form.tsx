"use client";

import { useState } from "react";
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
  const save = useAction(
    async () =>
      unwrap(
        api.users.me["notification-preferences"].$patch({
          json: { email_offers: emailOffers, email_chat: emailChat },
        }),
      ),
    { successToast: copy.account.preferencesSaved, errorToast: true },
  );

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={async (event) => {
        event.preventDefault();
        await save.run();
      }}
    >
      <p className="text-sm text-muted-foreground">{copy.account.notificationsBody}</p>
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
        <Button type="submit" className="w-full sm:w-auto" disabled={save.pending}>
          {save.pending ? copy.common.saving : copy.common.save}
        </Button>
      </div>
    </form>
  );
}
