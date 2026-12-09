"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { unwrap } from "@/lib/api/errors";
import { copy } from "@/lib/copy";
import { useAction } from "@/lib/hooks/use-action";
import { safeNextPath } from "@/lib/navigation";

export type TokenActionKind = "verify-email" | "email-change-confirm" | "email-change-cancel";

type TokenOutcome = { next: string | null };

const REDIRECT_SECONDS = 3;

const runners: Record<TokenActionKind, (token: string) => Promise<TokenOutcome>> = {
  "verify-email": async (token) => {
    const result = await unwrap(api.auth["verify-email"].$post({ json: { token } }));
    return { next: safeNextPath(result.data.next, "") || null };
  },
  "email-change-confirm": async (token) => {
    await unwrap(api.users.me["email-change"].confirm.$post({ json: { token } }));
    return { next: null };
  },
  "email-change-cancel": async (token) => {
    await unwrap(api.users.me["email-change"].cancel.$post({ json: { token } }));
    return { next: null };
  },
};

function RedirectCountdown({ href }: { href: string }) {
  const router = useRouter();
  const [seconds, setSeconds] = useState(REDIRECT_SECONDS);

  useEffect(() => {
    if (seconds <= 0) {
      router.replace(href);
      return;
    }
    const timer = window.setTimeout(() => setSeconds((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [seconds, href, router]);

  return (
    <>
      <Link href={href} replace className={buttonVariants()}>
        {copy.auth.continue}
      </Link>
      <p aria-live="polite" className="text-center text-sm text-muted-foreground">
        {copy.auth.redirectingIn(Math.max(seconds, 0))}
      </p>
    </>
  );
}

type TokenActionProps = {
  kind: TokenActionKind;
  token: string | null;
  pendingText: string;
  successText: string;
  confirmText?: string;
  confirmLabel?: string;
  successHref?: string;
  successLabel?: string;
};

export function TokenAction({
  kind,
  token,
  pendingText,
  successText,
  confirmText,
  confirmLabel,
  successHref = "/",
  successLabel = copy.auth.goHome,
}: TokenActionProps) {
  const router = useRouter();
  const [outcome, setOutcome] = useState<TokenOutcome | null>(null);
  const started = useRef(false);
  const action = useAction(async () => {
    if (!token) throw new Error("missing token");
    return runners[kind](token);
  });
  const { run } = action;

  useEffect(() => {
    if (confirmLabel || !token || started.current) return;
    started.current = true;
    void run().then((result) => {
      if (result !== undefined) {
        setOutcome(result);
        router.refresh();
      }
    });
  }, [confirmLabel, token, run, router]);

  if (!token) return <Alert variant="error">{copy.auth.verifyMissingToken}</Alert>;

  if (outcome) {
    return (
      <div className="flex flex-col gap-4">
        <Alert variant="success">{successText}</Alert>
        {outcome.next ? (
          <RedirectCountdown href={outcome.next} />
        ) : (
          <Link href={successHref} className={buttonVariants()}>
            {successLabel}
          </Link>
        )}
      </div>
    );
  }

  if (action.error) return <Alert variant="error">{action.error}</Alert>;

  if (confirmLabel) {
    return (
      <div className="flex flex-col gap-4">
        {confirmText ? <p className="text-sm">{confirmText}</p> : null}
        <Button
          variant="destructive"
          disabled={action.pending}
          onClick={async () => {
            const result = await run();
            if (result !== undefined) {
              setOutcome(result);
              router.refresh();
            }
          }}
        >
          {action.pending ? copy.auth.submitting : confirmLabel}
        </Button>
      </div>
    );
  }

  return <p className="text-sm text-muted-foreground">{pendingText}</p>;
}
