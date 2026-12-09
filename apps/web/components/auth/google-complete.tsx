"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { copy } from "@/lib/copy";

export function GoogleComplete({
  next,
  error,
  isNew,
}: {
  next: string;
  error: string | null;
  isNew: boolean;
}) {
  const router = useRouter();

  useEffect(() => {
    if (error || isNew) return;
    router.replace(next);
    router.refresh();
  }, [error, isNew, next, router]);

  if (error) {
    return (
      <div className="flex flex-col gap-4">
        <Alert variant="error">{copy.auth.googleErrors[error] ?? copy.auth.googleErrors.OAUTH_FAILED}</Alert>
        <Link href="/login" className={buttonVariants({ variant: "outline" })}>
          {copy.auth.goToLogin}
        </Link>
      </div>
    );
  }

  if (isNew) {
    return (
      <div className="flex flex-col gap-4">
        <Alert variant="success">{copy.auth.googleWelcome}</Alert>
        <Link href={next} className={buttonVariants()}>
          {copy.auth.goHome}
        </Link>
      </div>
    );
  }

  return <p className="text-sm text-muted-foreground">{copy.auth.googleCompleting}</p>;
}
