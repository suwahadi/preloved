"use client";

import { useEffect } from "react";
import { copy } from "@/lib/copy";
import { reportClientError } from "@/lib/sentry/report";

export default function GlobalError({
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
    <html lang="id">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: 0 }}>
        <main
          style={{
            maxWidth: "28rem",
            margin: "0 auto",
            padding: "5rem 1rem",
            textAlign: "center",
            display: "flex",
            flexDirection: "column",
            gap: "1rem",
            alignItems: "center",
          }}
        >
          <h1 style={{ fontSize: "1.5rem", fontWeight: 600 }}>{copy.common.errorTitle}</h1>
          <p>{copy.common.unexpectedError}</p>
          <button
            type="button"
            onClick={reset}
            style={{ padding: "0.5rem 1rem", borderRadius: "0.5rem", border: "1px solid #1f7a5a" }}
          >
            {copy.common.retry}
          </button>
        </main>
      </body>
    </html>
  );
}
