"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { copy } from "@/lib/copy";
import { reportClientError } from "@/lib/sentry/report";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportClientError(error);
  }, [error]);

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-20 text-center">
      <h1 className="text-2xl font-semibold">{copy.common.errorTitle}</h1>
      <p className="text-muted-foreground">{copy.common.unexpectedError}</p>
      <Button onClick={reset}>{copy.common.retry}</Button>
    </div>
  );
}
