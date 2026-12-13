"use client";

import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";

export function PasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const change = useAction(
    async () =>
      unwrap(
        api.users.me.password.$patch({
          json: { new_password: newPassword, ...(hasPassword ? { current_password: currentPassword } : {}) },
        }),
      ),
    { successToast: copy.account.passwordChanged, errorToast: "unlessFieldErrors" },
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await change.run()) {
      setCurrentPassword("");
      setNewPassword("");
    }
  }

  const fieldErrors = change.fieldErrors;
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {!hasPassword ? <p className="text-sm text-muted-foreground">{copy.account.setPasswordBody}</p> : null}
      {hasPassword ? (
        <FormField
          id="current_password"
          label={copy.account.currentPassword}
          type="password"
          autoComplete="current-password"
          value={currentPassword}
          onChange={(event) => setCurrentPassword(event.target.value)}
          error={fieldErrors.current_password}
        />
      ) : null}
      <FormField
        id="new_password"
        label={copy.auth.newPassword}
        type="password"
        autoComplete="new-password"
        hint={copy.auth.passwordHint}
        value={newPassword}
        onChange={(event) => setNewPassword(event.target.value)}
        error={fieldErrors.new_password}
      />
      <div>
        <Button type="submit" className="w-full sm:w-auto" disabled={change.pending}>
          {change.pending ? copy.common.saving : copy.common.save}
        </Button>
      </div>
    </form>
  );
}
