import type { Breadcrumb, ErrorEvent } from "@sentry/nextjs";

const emailPattern = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const phonePattern = /(?:\+62|62|0)8[0-9][0-9 -]{6,13}[0-9]/g;
const allowedHeaders = new Set(["user-agent", "accept-language", "referer"]);

export function redactText(value: string): string {
  return value.replace(emailPattern, "[email]").replace(phonePattern, "[phone]");
}

export function stripQuery(value: string): string {
  const queryIndex = value.search(/[?#]/);
  return queryIndex === -1 ? value : value.slice(0, queryIndex);
}

function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  const next: Breadcrumb = { ...breadcrumb };
  if (next.message) next.message = redactText(next.message);
  if (next.data) {
    const data: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(next.data)) {
      if (key === "body" || key === "request_body" || key === "response_body") continue;
      data[key] = typeof value === "string" ? redactText(stripQuery(value)) : value;
    }
    next.data = data;
  }
  return next;
}

export function scrubEvent(event: ErrorEvent): ErrorEvent {
  if (event.request) {
    const headers: Record<string, string> = {};
    for (const [name, value] of Object.entries(event.request.headers ?? {})) {
      if (!allowedHeaders.has(name.toLowerCase())) continue;
      headers[name] = name.toLowerCase() === "referer" ? stripQuery(value) : value;
    }
    event.request = {
      method: event.request.method,
      url: event.request.url ? stripQuery(event.request.url) : undefined,
      headers,
    };
  }
  if (event.user) event.user = event.user.id ? { id: event.user.id } : {};
  if (event.message) event.message = redactText(event.message);
  for (const exception of event.exception?.values ?? []) {
    if (exception.value) exception.value = redactText(exception.value);
  }
  if (event.breadcrumbs) event.breadcrumbs = event.breadcrumbs.map(scrubBreadcrumb);
  return event;
}

export type SentryRuntimeOptions = {
  dsn: string;
  environment: string;
  release: string | undefined;
};

export function sentryOptions(runtime: SentryRuntimeOptions) {
  return {
    dsn: runtime.dsn,
    environment: runtime.environment,
    release: runtime.release,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    tracesSampleRate: 0,
    beforeSend: scrubEvent,
    beforeBreadcrumb: (breadcrumb: Breadcrumb) => scrubBreadcrumb(breadcrumb),
  };
}
