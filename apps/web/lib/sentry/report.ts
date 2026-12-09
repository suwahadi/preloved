import { publicEnv } from "@/lib/env";

type SentryModule = typeof import("@sentry/nextjs");

let loading: Promise<SentryModule | null> | null = null;

export function loadClientSentry(): Promise<SentryModule | null> {
  if (!publicEnv.sentryDsn) return Promise.resolve(null);
  if (!loading) {
    loading = Promise.all([import("@sentry/nextjs"), import("./scrub")])
      .then(([Sentry, { sentryOptions }]) => {
        Sentry.init(
          sentryOptions({
            dsn: publicEnv.sentryDsn,
            environment: process.env.NEXT_PUBLIC_APP_ENV || "development",
            release: process.env.NEXT_PUBLIC_GIT_SHA,
          }),
        );
        return Sentry;
      })
      .catch(() => null);
  }
  return loading;
}

export function reportClientError(error: unknown): void {
  void loadClientSentry().then((Sentry) => {
    Sentry?.captureException(error);
  });
}
