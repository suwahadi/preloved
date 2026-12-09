import * as Sentry from "@sentry/bun";
import { getEnv } from "../config/env";

let initialized = false;

const scrubbedHeaders = new Set(["cookie", "authorization", "x-csrf-token", "idempotency-key", "set-cookie"]);
const scrubbedPathPattern = /\/(auth|bank-accounts|withdrawals|users\/me)/;

export function initSentry(): void {
  const env = getEnv();
  if (!env.SENTRY_DSN_API || initialized) return;
  Sentry.init({
    dsn: env.SENTRY_DSN_API,
    environment: env.SENTRY_ENVIRONMENT,
    release: env.GIT_SHA,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    tracesSampleRate: 0,
    beforeSend(event) {
      const request = event.request;
      if (request) {
        if (request.headers) {
          for (const name of Object.keys(request.headers)) {
            if (scrubbedHeaders.has(name.toLowerCase())) delete request.headers[name];
          }
        }
        delete request.cookies;
        if (request.url && scrubbedPathPattern.test(request.url)) delete request.data;
      }
      if (event.user) {
        event.user = event.user.id ? { id: event.user.id } : {};
      }
      return event;
    },
  });
  initialized = true;
}

export function captureException(error: unknown, context: Record<string, unknown> = {}): void {
  if (!initialized) return;
  Sentry.withScope((scope) => {
    scope.setContext("request", context);
    Sentry.captureException(error);
  });
}
