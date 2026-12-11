"use client";

import { PASSWORD_MIN_LENGTH } from "@preloved/shared";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { FormField } from "@/components/ui/form-field";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { adminCopy } from "@/lib/copy/admin";
import { useAction } from "@/lib/hooks/use-action";

export function AdminPasswordForm({ userId, userName }: { userId: string; userName: string }) {
  const router = useRouter();
  const confirm = useConfirm();
  const text = adminCopy.users.password;
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [touched, setTouched] = useState(false);
  const change = useAction(
    async () => unwrap(api.admin.users[":id"].password.$post({ param: { id: userId }, json: { password } })),
    { successToast: text.done },
  );
  const mismatch = repeat.length > 0 && repeat !== password;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTouched(true);
    if (password !== repeat) return;
    const confirmed = await confirm({
      title: text.confirmTitle,
      description: text.confirmBody,
      confirmLabel: text.submit,
      tone: "danger",
      details: [{ label: adminCopy.nav.users, value: userName }],
    });
    if (!confirmed) return;
    if (await change.run()) {
      setPassword("");
      setRepeat("");
      setTouched(false);
      router.refresh();
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-lg border border-border p-4" noValidate>
      <p className="text-sm text-muted-foreground">{text.hint}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField
          id="admin-new-password"
          type="password"
          label={text.newPassword}
          hint={text.newPasswordHint}
          autoComplete="new-password"
          maxLength={128}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={change.fieldErrors.password}
        />
        <FormField
          id="admin-repeat-password"
          type="password"
          label={text.repeat}
          autoComplete="new-password"
          maxLength={128}
          value={repeat}
          onChange={(event) => setRepeat(event.target.value)}
          error={mismatch && (touched || repeat.length >= password.length) ? text.mismatch : undefined}
        />
      </div>
      {change.error && !change.fieldErrors.password ? <Alert variant="error">{change.error}</Alert> : null}
      <Button
        type="submit"
        variant="destructive"
        className="w-full sm:w-auto sm:self-start"
        disabled={change.pending || password.length < PASSWORD_MIN_LENGTH || repeat.length === 0}
      >
        {text.submit}
      </Button>
    </form>
  );
}
