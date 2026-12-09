export type AnalyticsEvent =
  | "search"
  | "product_view"
  | "favorite_add"
  | "offer_create"
  | "checkout_start"
  | "payment_success"
  | "listing_publish";

type UmamiTracker = { track: (event: string, data?: Record<string, string | number>) => void };

declare global {
  interface Window {
    umami?: UmamiTracker;
  }
}

export function track(event: AnalyticsEvent, data?: Record<string, string | number>): void {
  if (typeof window === "undefined") return;
  try {
    window.umami?.track(event, data);
  } catch {
    return;
  }
}
