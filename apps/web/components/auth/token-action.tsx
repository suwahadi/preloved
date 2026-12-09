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

export type TokenActionKind = "verify-email" | "email-change-confirm" | "email-change-cancel";

const runners: Record<TokenActionKind, (token: string) => Promise<unknown>> = {
  "verify-email": (token) => unwrap(api.auth["verify-email"].$post({ json: { token } })),
  "email-change-confirm": (token) => unwrap(api.users.me["email-change"].confirm.$post({ json: { token } })),
  "email-change-cancel": (token) => unwrap(api.users.me["email-change"].cancel.$post({ json: { token } })),
};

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
  const [done, setDone] = useState(false);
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
        setDone(true);
        router.refresh();
      }
    });
  }, [confirmLabel, token, run, router]);

  if (!token) return <Alert variant="error">{copy.auth.verifyMissingToken}</Alert>;

  if (done) {
    return (
      <div className="flex flex-col gap-4">
        <Alert variant="success">{successText}</Alert>
        <Link href={successHref} className={buttonVariants()}>
          {successLabel}
        </Link>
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
            if ((await run()) !== undefined) {
              setDone(true);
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
