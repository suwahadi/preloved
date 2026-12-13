"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";
import { GoogleButton, OrDivider } from "./google-button";
import { Turnstile } from "./turnstile";

const captchaCodes = new Set(["CAPTCHA_REQUIRED", "CAPTCHA_INVALID"]);

export function LoginForm({ next }: { next: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [needsCaptcha, setNeedsCaptcha] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const login = useAction(
    async () =>
      unwrap(
        api.auth.login.$post({
          json: { email, password, ...(needsCaptcha && token ? { turnstile_token: token } : {}) },
        }),
      ),
    {
      onError: (error) => {
        if (captchaCodes.has(error.code)) setNeedsCaptcha(true);
        setResetKey((value) => value + 1);
      },
    },
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await login.run()) {
      router.push(next);
      router.refresh();
    }
  }

  const showError = Boolean(login.error);

  return (
    <div className="flex flex-col">
      <GoogleButton next={next} />
      <OrDivider />
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        {showError ? <Alert variant="error">{login.error}</Alert> : null}
        <FormField
          id="email"
          label={copy.auth.email}
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={login.fieldErrors.email}
        />
        <FormField
          id="password"
          label={copy.auth.password}
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={login.fieldErrors.password}
        />
        <div className="flex justify-end">
          <Link href="/forgot-password" className="text-sm text-primary hover:underline">
            {copy.auth.forgotLink}
          </Link>
        </div>
        {needsCaptcha ? <Turnstile action="login" onToken={setToken} resetKey={resetKey} /> : null}
        <Button type="submit" size="lg" disabled={login.pending || (needsCaptcha && !token)}>
          {login.pending ? copy.auth.submitting : copy.auth.submitLogin}
        </Button>
      </form>
    </div>
  );
}
