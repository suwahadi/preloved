"use client";

import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { FormField } from "@/components/ui/form-field";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";

const CONFIRMATION_WORD = "HAPUS";

export function DeleteAccountForm({ requiresPassword }: { requiresPassword: boolean }) {
  const router = useRouter();
  const confirm = useConfirm();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const remove = useAction(async () =>
    unwrap(
      api.users.me.delete.$post({
        json: {
          confirmation: CONFIRMATION_WORD,
          ...(requiresPassword ? { password } : {}),
        },
      }),
    ),
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (confirmation !== CONFIRMATION_WORD) return;
    const confirmed = await confirm({
      title: copy.dialogs.deleteAccount.title,
      description: copy.dialogs.deleteAccount.body,
      confirmLabel: copy.dialogs.deleteAccount.action,
      tone: "danger",
    });
    if (!confirmed) return;
    if (await remove.run()) {
      router.push("/");
      router.refresh();
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {requiresPassword ? (
        <FormField
          id="delete-password"
          label={copy.deleteAccount.password}
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={remove.fieldErrors.password}
          required
        />
      ) : (
        <Alert variant="info">{copy.deleteAccount.googleHint}</Alert>
      )}
      <FormField
        id="delete-confirmation"
        label={copy.deleteAccount.confirmation}
        autoComplete="off"
        value={confirmation}
        onChange={(event) => setConfirmation(event.target.value)}
        required
      />
      {remove.error && Object.keys(remove.fieldErrors).length === 0 ? (
        <Alert variant="error">{remove.error}</Alert>
      ) : null}
      <Button
        type="submit"
        variant="destructive"
        className="w-full sm:w-auto sm:self-start"
        disabled={remove.pending || confirmation !== CONFIRMATION_WORD || (requiresPassword && !password)}
      >
        {copy.deleteAccount.submit}
      </Button>
    </form>
  );
}
