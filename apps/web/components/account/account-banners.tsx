"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import type { CurrentUser } from "@/lib/api/server";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";

function VerifyEmailBanner() {
  const [sent, setSent] = useState(false);
  const resend = useAction(async () =>
    unwrap(
      api.auth["resend-verification"].$post({
        json: { next: `${window.location.pathname}${window.location.search}` },
      }),
    ),
  );
  return (
    <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-2">
      <span>{sent ? copy.banner.resent : (resend.error ?? copy.banner.verifyEmail)}</span>
      {sent ? null : (
        <Button
          size="sm"
          variant="outline"
          disabled={resend.pending}
          onClick={async () => {
            if (await resend.run()) setSent(true);
          }}
        >
          {copy.banner.resend}
        </Button>
      )}
    </Alert>
  );
}

function ConsentBanner({ agePending }: { agePending: boolean }) {
  const router = useRouter();
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const accept = useAction(async () =>
    unwrap(
      api.users.me.consents.$post({
        json: { accept_terms: true, ...(agePending ? { age_confirmed: ageConfirmed } : {}) },
      }),
    ),
  );
  return (
    <Alert variant="info" className="flex flex-col gap-3">
      <div>
        <p className="font-medium">{copy.banner.consentTitle}</p>
        <p>
          {copy.banner.consentBody}{" "}
          <Link href="/terms" className="underline">
            {copy.nav.terms}
          </Link>{" "}
          ·{" "}
          <Link href="/privacy" className="underline">
            {copy.nav.privacy}
          </Link>
        </p>
      </div>
      {agePending ? (
        <Checkbox
          id="consent-age"
          label={copy.banner.consentAge}
          checked={ageConfirmed}
          onChange={(event) => setAgeConfirmed(event.target.checked)}
          error={accept.fieldErrors.age_confirmed}
        />
      ) : null}
      {accept.error && !accept.fieldErrors.age_confirmed ? (
        <p className="text-destructive">{accept.error}</p>
      ) : null}
      <div>
        <Button
          size="sm"
          disabled={accept.pending || (agePending && !ageConfirmed)}
          onClick={async () => {
            if (await accept.run()) router.refresh();
          }}
        >
          {copy.banner.consentAccept}
        </Button>
      </div>
    </Alert>
  );
}

export function AccountBanners({ me }: { me: CurrentUser | null }) {
  if (!me) return null;
  const showVerify = !me.flags.email_verified;
  const showConsent = me.flags.consent_pending;
  if (!showVerify && !showConsent) return null;
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 pt-4">
      {showVerify ? <VerifyEmailBanner /> : null}
      {showConsent ? <ConsentBanner agePending={me.flags.age_confirmation_pending} /> : null}
    </div>
  );
}
