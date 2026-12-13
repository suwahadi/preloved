import { safeNextPath } from "@preloved/shared";

export { safeNextPath };

export const guestIntents = ["favorite", "follow", "chat", "offer"] as const;

export type GuestIntent = (typeof guestIntents)[number];

export type PendingIntent = { intent: GuestIntent; target: string };

const INTENT_PARAM = "intent";
const INTENT_TARGET_PARAM = "intent_id";
const INTENT_TARGET = /^[A-Za-z0-9_.-]{1,64}$/;
const LOCAL_ORIGIN = "http://local.invalid";

const authPrefixes = [
  "/welcome",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/email-change",
  "/auth",
];

function isGuestIntent(value: string | null): value is GuestIntent {
  return guestIntents.some((intent) => intent === value);
}

export function loginHref(next: string): string {
  const path = safeNextPath(next);
  return path === "/" ? "/login" : `/login?next=${encodeURIComponent(path)}`;
}

export function welcomeHref(next: string): string {
  const path = safeNextPath(next);
  return path === "/" ? "/welcome" : `/welcome?next=${encodeURIComponent(path)}`;
}

export function registerHref(next: string): string {
  const path = safeNextPath(next);
  return path === "/" ? "/register" : `/register?next=${encodeURIComponent(path)}`;
}

export function isAuthPath(pathname: string): boolean {
  return authPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function returnPathFor(pathname: string | null, search = ""): string {
  if (!pathname || isAuthPath(pathname)) return "/";
  const query = search && !search.startsWith("?") ? `?${search}` : search;
  return safeNextPath(`${pathname}${query}`);
}

export function withIntent(path: string, intent: GuestIntent, target: string): string {
  const url = new URL(safeNextPath(path), LOCAL_ORIGIN);
  url.searchParams.set(INTENT_PARAM, intent);
  url.searchParams.set(INTENT_TARGET_PARAM, target);
  return `${url.pathname}${url.search}`;
}

export function readIntent(params: URLSearchParams): PendingIntent | null {
  const intent = params.get(INTENT_PARAM);
  const target = params.get(INTENT_TARGET_PARAM);
  if (!isGuestIntent(intent) || !target || !INTENT_TARGET.test(target)) return null;
  return { intent, target };
}

export function withoutIntent(pathname: string, params: URLSearchParams): string {
  const rest = new URLSearchParams(params);
  rest.delete(INTENT_PARAM);
  rest.delete(INTENT_TARGET_PARAM);
  const query = rest.toString();
  return query ? `${pathname}?${query}` : pathname;
}

export type NavMatcher<Key extends string> = { key: Key; prefixes: readonly string[] };

function prefixMatches(pathname: string, prefix: string): boolean {
  if (prefix === "/") return pathname === "/";
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function activeNavKey<Key extends string>(
  pathname: string | null,
  matchers: ReadonlyArray<NavMatcher<Key>>,
): Key | null {
  if (!pathname) return null;
  let best: { key: Key; length: number } | null = null;
  for (const matcher of matchers) {
    for (const prefix of matcher.prefixes) {
      if (prefixMatches(pathname, prefix) && (best === null || prefix.length > best.length)) {
        best = { key: matcher.key, length: prefix.length };
      }
    }
  }
  return best?.key ?? null;
}
