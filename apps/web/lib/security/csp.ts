export const MIDTRANS_ORIGINS = ["https://app.midtrans.com", "https://app.sandbox.midtrans.com"] as const;
export const TURNSTILE_ORIGIN = "https://challenges.cloudflare.com";

export type CspInput = {
  nonce: string;
  isDev: boolean;
  apiUrl: string;
  mediaBaseUrl: string;
  analyticsOrigin?: string;
  sentryDsn?: string;
};

function originOf(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function sentryIngestOrigin(dsn: string | undefined): string | null {
  return originOf(dsn);
}

function unique(values: Array<string | null>): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value)))];
}

export function buildCsp(input: CspInput): string {
  const api = originOf(input.apiUrl);
  const media = originOf(input.mediaBaseUrl);
  const analytics = originOf(input.analyticsOrigin);
  const sentry = sentryIngestOrigin(input.sentryDsn);
  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": unique([
      "'self'",
      `'nonce-${input.nonce}'`,
      ...MIDTRANS_ORIGINS,
      TURNSTILE_ORIGIN,
      analytics,
      input.isDev ? "'unsafe-eval'" : null,
    ]),
    "frame-src": [...MIDTRANS_ORIGINS, TURNSTILE_ORIGIN],
    "img-src": unique(["'self'", "data:", "blob:", media, api, ...MIDTRANS_ORIGINS]),
    "connect-src": unique(["'self'", api, analytics, sentry, ...MIDTRANS_ORIGINS]),
    "style-src": ["'self'", "'unsafe-inline'"],
    "font-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
  };
  const parts = Object.entries(directives).map(([name, values]) => `${name} ${values.join(" ")}`);
  if (!input.isDev) parts.push("upgrade-insecure-requests");
  return parts.join("; ");
}

export function securityHeaders(isProductionLike: boolean): Record<string, string> {
  const headers: Record<string, string> = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "X-Frame-Options": "DENY",
  };
  if (isProductionLike) headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains";
  return headers;
}
