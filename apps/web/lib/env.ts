function trimSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

export const publicEnv = {
  appUrl: trimSlash(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  apiUrl: trimSlash(process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001"),
  mediaBaseUrl: trimSlash(process.env.NEXT_PUBLIC_MEDIA_BASE_URL ?? "http://localhost:8333/public-media"),
  turnstileSiteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "",
  analyticsOrigin: trimSlash(process.env.NEXT_PUBLIC_ANALYTICS_ORIGIN ?? ""),
  umamiWebsiteId: process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID ?? "",
  sentryDsn: process.env.NEXT_PUBLIC_SENTRY_DSN ?? "",
  midtransIsProduction: process.env.NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION === "true",
  midtransClientKey: process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY ?? "",
} as const;

export const APP_NAME = "Marketplace Preloved";
