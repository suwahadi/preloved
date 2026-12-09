import { type NextRequest, NextResponse } from "next/server";
import { publicEnv } from "./lib/env";
import { buildCsp, securityHeaders } from "./lib/security/csp";

const protectedPrefixes = [
  "/account",
  "/dashboard",
  "/admin",
  "/inbox",
  "/notifications",
  "/checkout",
  "/disputes",
];

function isProtected(pathname: string): boolean {
  return protectedPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (isProtected(pathname) && !request.cookies.has("sid")) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const appEnv = process.env.APP_ENV ?? "development";
  const csp = buildCsp({
    nonce,
    isDev: process.env.NODE_ENV === "development",
    apiUrl: publicEnv.apiUrl,
    mediaBaseUrl: publicEnv.mediaBaseUrl,
    analyticsOrigin: pathname.startsWith("/admin") ? "" : publicEnv.analyticsOrigin,
    sentryDsn: publicEnv.sentryDsn,
  });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("x-pathname", pathname);
  requestHeaders.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  for (const [name, value] of Object.entries(
    securityHeaders(appEnv === "production" || appEnv === "staging"),
  )) {
    response.headers.set(name, value);
  }
  if (appEnv === "staging") response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export const config = {
  matcher: [
    {
      source:
        "/((?!_next/static|_next/image|favicon.ico|icons/|manifest.webmanifest|sw.js|offline.html|robots.txt|sitemap).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
