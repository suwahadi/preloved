import type { AppType } from "@preloved/api/app-type";
import { hc } from "hono/client";
import { publicEnv } from "../env";

const CSRF_COOKIE = "csrf_token";
const unsafeMethods = new Set(["POST", "PUT", "PATCH", "DELETE"]);

let pendingCsrf: Promise<string> | null = null;

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  for (const part of document.cookie.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

async function fetchCsrfToken(): Promise<string> {
  const response = await fetch(`${publicEnv.apiUrl}/api/v1/auth/csrf`, { credentials: "include" });
  const body = (await response.json()) as { data: { csrf_token: string } };
  return body.data.csrf_token;
}

export async function getCsrfToken(): Promise<string> {
  const existing = readCookie(CSRF_COOKIE);
  if (existing) return existing;
  pendingCsrf ??= fetchCsrfToken().finally(() => {
    pendingCsrf = null;
  });
  return pendingCsrf;
}

export const browserFetch: typeof fetch = Object.assign(
  async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const method = (init.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const headers = new Headers(init.headers ?? (input instanceof Request ? input.headers : undefined));
    if (unsafeMethods.has(method) && !headers.has("x-csrf-token")) {
      headers.set("x-csrf-token", await getCsrfToken());
    }
    return fetch(input, { ...init, headers, credentials: "include" });
  },
  { preconnect: fetch.preconnect },
);

export const api = hc<AppType>(`${publicEnv.apiUrl}/api/v1`, { fetch: browserFetch });

export type Api = typeof api;
