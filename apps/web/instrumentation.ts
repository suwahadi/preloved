import type { Instrumentation } from "next";

function serverDsn(): string {
  return process.env.SENTRY_DSN_WEB || process.env.NEXT_PUBLIC_SENTRY_DSN || "";
}

export async function register(): Promise<void> {
  const dsn = serverDsn();
  if (!dsn) return;
  if (process.env.NEXT_RUNTIME !== "nodejs" && process.env.NEXT_RUNTIME !== "edge") return;
  const [Sentry, { sentryOptions }] = await Promise.all([
    import("@sentry/nextjs"),
    import("./lib/sentry/scrub"),
  ]);
  Sentry.init(
    sentryOptions({
      dsn,
      environment: process.env.SENTRY_ENVIRONMENT || process.env.APP_ENV || "development",
      release: process.env.GIT_SHA,
    }),
  );
}

export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (!serverDsn()) return;
  const Sentry = await import("@sentry/nextjs");
  Sentry.captureRequestError(error, request, context);
};
