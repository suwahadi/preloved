"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";

export function ResetPasswordForm({ token }: { token: string }) {
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  const reset = useAction(async () =>
    unwrap(api.auth["reset-password"].$post({ json: { token, password } })),
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await reset.run()) setDone(true);
  }

  if (done) {
    return (
      <div className="flex flex-col gap-4">
        <Alert variant="success">{copy.auth.resetDone}</Alert>
        <Link href="/login" className={buttonVariants()}>
          {copy.auth.goToLogin}
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {reset.error && !reset.fieldErrors.password ? <Alert variant="error">{reset.error}</Alert> : null}
      <FormField
        id="password"
        label={copy.auth.newPassword}
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        maxLength={128}
        hint={copy.auth.passwordHint}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        error={reset.fieldErrors.password}
      />
      <Button type="submit" disabled={reset.pending}>
        {reset.pending ? copy.auth.submitting : copy.auth.resetSubmit}
      </Button>
    </form>
  );
}
