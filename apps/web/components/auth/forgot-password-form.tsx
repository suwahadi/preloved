"use client";

import { type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";
import { Turnstile } from "./turnstile";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [done, setDone] = useState(false);
  const forgot = useAction(
    async () =>
      unwrap(
        api.auth["forgot-password"].$post({ json: { email, ...(token ? { turnstile_token: token } : {}) } }),
      ),
    { onError: () => setResetKey((value) => value + 1) },
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await forgot.run()) setDone(true);
  }

  if (done) return <Alert variant="success">{copy.auth.forgotDone}</Alert>;

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      {forgot.error && !forgot.fieldErrors.email ? <Alert variant="error">{forgot.error}</Alert> : null}
      <FormField
        id="email"
        label={copy.auth.email}
        type="email"
        autoComplete="email"
        required
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        error={forgot.fieldErrors.email}
      />
      <Turnstile action="forgot_password" onToken={setToken} resetKey={resetKey} />
      <Button type="submit" disabled={forgot.pending || !token}>
        {forgot.pending ? copy.auth.submitting : copy.auth.forgotSubmit}
      </Button>
    </form>
  );
}
