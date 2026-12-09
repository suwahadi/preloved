import type { Context } from "hono";

export const PUBLIC_CACHE = "public, max-age=60, stale-while-revalidate=300";
export const PUBLIC_LONG_CACHE = "public, max-age=3600, stale-while-revalidate=86400";
export const PRIVATE_NO_STORE = "private, no-store";

export function setPublicCache(c: Context, value: string = PUBLIC_CACHE): void {
  c.header("Cache-Control", value);
}
