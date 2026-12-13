"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";
import { GoogleButton, OrDivider } from "./google-button";
import { Turnstile } from "./turnstile";

export function RegisterForm({ next }: { next: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const register = useAction(
    async () =>
      unwrap(
        api.auth.register.$post({
          json: {
            name,
            email,
            password,
            accept_terms: acceptTerms,
            age_confirmed: ageConfirmed,
            ...(token ? { turnstile_token: token } : {}),
            ...(next !== "/" ? { next } : {}),
          },
        }),
      ),
    { onError: () => setResetKey((value) => value + 1) },
  );

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (await register.run()) {
      router.push(next);
      router.refresh();
    }
  }

  const fieldError = register.fieldErrors;
  const generalError =
    register.error && !fieldError.email && !fieldError.password && !fieldError.name ? register.error : null;

  return (
    <div className="flex flex-col">
      <GoogleButton next={next} />
      <OrDivider />
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        {generalError ? <Alert variant="error">{generalError}</Alert> : null}
        <FormField
          id="name"
          label={copy.auth.name}
          autoComplete="name"
          required
          maxLength={120}
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={fieldError.name}
        />
        <FormField
          id="email"
          label={copy.auth.email}
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={fieldError.email}
        />
        <FormField
          id="password"
          label={copy.auth.password}
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
          hint={copy.auth.passwordHint}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={fieldError.password}
        />
        <Checkbox
          id="accept_terms"
          checked={acceptTerms}
          onChange={(event) => setAcceptTerms(event.target.checked)}
          error={fieldError.accept_terms}
          label={
            <>
              {copy.auth.acceptTermsPrefix}{" "}
              <Link href="/terms" target="_blank" className="text-primary underline">
                {copy.nav.terms}
              </Link>{" "}
              {copy.auth.acceptTermsAnd}{" "}
              <Link href="/privacy" target="_blank" className="text-primary underline">
                {copy.nav.privacy}
              </Link>
              .
            </>
          }
        />
        <Checkbox
          id="age_confirmed"
          checked={ageConfirmed}
          onChange={(event) => setAgeConfirmed(event.target.checked)}
          error={fieldError.age_confirmed}
          label={copy.auth.ageConfirmed}
        />
        <Turnstile action="register" onToken={setToken} resetKey={resetKey} />
        <Button
          type="submit"
          size="lg"
          disabled={register.pending || !token || !acceptTerms || !ageConfirmed}
        >
          {register.pending ? copy.auth.submitting : copy.auth.submitRegister}
        </Button>
      </form>
    </div>
  );
}
