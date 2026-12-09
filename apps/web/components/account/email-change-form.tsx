"use client";

import { type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";

export function EmailChangeForm({
  currentEmail,
  hasPassword,
}: {
  currentEmail: string;
  hasPassword: boolean;
}) {
  const [newEmail, setNewEmail] = useState("");
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  const request = useAction(async () =>
    unwrap(
      api.users.me["email-change"].$post({
        json: { new_email: newEmail, ...(hasPassword ? { password } : {}) },
      }),
    ),
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDone(false);
    if (await request.run()) {
      setDone(true);
      setPassword("");
    }
  }

  const fieldErrors = request.fieldErrors;
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <p className="text-sm">
        {copy.account.currentEmail}: <span className="font-medium">{currentEmail}</span>
      </p>
      {done ? <Alert variant="success">{copy.account.emailChangeSent}</Alert> : null}
      {request.error && !fieldErrors.new_email && !fieldErrors.password ? (
        <Alert variant="error">{request.error}</Alert>
      ) : null}
      <FormField
        id="new_email"
        label={copy.account.newEmail}
        type="email"
        autoComplete="email"
        value={newEmail}
        onChange={(event) => setNewEmail(event.target.value)}
        error={fieldErrors.new_email}
      />
      {hasPassword ? (
        <FormField
          id="email_password"
          label={copy.account.confirmPassword}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={fieldErrors.password}
        />
      ) : null}
      <div>
        <Button type="submit" disabled={request.pending}>
          {request.pending ? copy.common.saving : copy.account.emailTitle}
        </Button>
      </div>
    </form>
  );
}
