import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { CookieOptions } from "hono/utils/cookie";
import { getEnv } from "../config/env";

export const SESSION_COOKIE = "sid";
export const CSRF_COOKIE = "csrf_token";
export const DEVICE_COOKIE = "device_id";
export const OAUTH_COOKIE = "oauth_state";

function baseOptions(): CookieOptions {
  const env = getEnv();
  const secure =
    env.APP_ENV === "production" || env.APP_ENV === "staging" || env.APP_URL.startsWith("https://");
  const options: CookieOptions = { path: "/", sameSite: "Lax", secure };
  if (env.COOKIE_DOMAIN && env.COOKIE_DOMAIN !== "localhost") {
    options.domain = env.COOKIE_DOMAIN;
  }
  return options;
}

export function setSessionCookie(c: Context, token: string, maxAgeSeconds: number): void {
  setCookie(c, SESSION_COOKIE, token, { ...baseOptions(), httpOnly: true, maxAge: maxAgeSeconds });
}

export function clearSessionCookie(c: Context): void {
  deleteCookie(c, SESSION_COOKIE, baseOptions());
}

export function setCsrfCookie(c: Context, token: string): void {
  setCookie(c, CSRF_COOKIE, token, { ...baseOptions(), httpOnly: false, maxAge: 60 * 60 * 24 * 30 });
}

export function setDeviceCookie(c: Context, deviceId: string): void {
  setCookie(c, DEVICE_COOKIE, deviceId, { ...baseOptions(), httpOnly: true, maxAge: 60 * 60 * 24 * 400 });
}

export function setOAuthCookie(c: Context, sealed: string): void {
  setCookie(c, OAUTH_COOKIE, sealed, { ...baseOptions(), httpOnly: true, maxAge: 600 });
}

export function clearOAuthCookie(c: Context): void {
  deleteCookie(c, OAUTH_COOKIE, baseOptions());
}

export function readCookie(c: Context, name: string): string | undefined {
  return getCookie(c, name);
}
