import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import Script from "next/script";
import { type ReactNode, Suspense } from "react";
import { AccountBanners } from "@/components/account/account-banners";
import { SiteFooter } from "@/components/layout/site-footer";
import { MobileNav, SiteHeader } from "@/components/layout/site-header";
import { IntentRunner } from "@/components/providers/intent-runner";
import { NonceProvider } from "@/components/providers/nonce-provider";
import { ServiceWorkerRegistration } from "@/components/providers/service-worker";
import { EventStreamProvider } from "@/components/realtime/event-stream";
import { ConfirmProvider } from "@/components/ui/confirm-dialog";
import { ToastProvider } from "@/components/ui/toast";
import { getCurrentUser } from "@/lib/api/server";
import { copy } from "@/lib/copy";
import { publicEnv } from "@/lib/env";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.appUrl),
  title: { default: copy.common.appName, template: `%s · ${copy.common.appName}` },
  description: copy.common.tagline,
  applicationName: copy.common.appName,
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icons/icon.svg", type: "image/svg+xml" },
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: { url: "/icons/apple-touch-icon.png", sizes: "180x180" },
  },
  openGraph: { siteName: copy.common.appName, locale: "id_ID", type: "website" },
};

export const viewport: Viewport = {
  themeColor: "#00683d",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [headerStore, me] = await Promise.all([headers(), getCurrentUser()]);
  const nonce = headerStore.get("x-nonce") ?? undefined;
  const pathname = headerStore.get("x-pathname") ?? "/";
  const isAdmin = pathname === "/admin" || pathname.startsWith("/admin/");
  const analyticsEnabled = Boolean(publicEnv.analyticsOrigin && publicEnv.umamiWebsiteId) && !isAdmin;
  return (
    <html lang="id">
      <body className="flex min-h-dvh flex-col">
        <NonceProvider nonce={nonce}>
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2"
          >
            {copy.common.skipToContent}
          </a>
          <ToastProvider>
            <ConfirmProvider>
              <EventStreamProvider enabled={Boolean(me?.flags.email_verified)}>
                <SiteHeader me={me} />
                <AccountBanners me={me} />
                <main id="main" className="flex-1">
                  {children}
                </main>
                <SiteFooter mobileNavSpace={!isAdmin} />
                {isAdmin ? null : <MobileNav signedIn={Boolean(me)} />}
                <Suspense fallback={null}>
                  <IntentRunner signedIn={Boolean(me)} />
                </Suspense>
              </EventStreamProvider>
            </ConfirmProvider>
          </ToastProvider>
          <ServiceWorkerRegistration enabled={process.env.NODE_ENV === "production"} />
          {analyticsEnabled ? (
            <Script
              src={`${publicEnv.analyticsOrigin}/script.js`}
              data-website-id={publicEnv.umamiWebsiteId}
              data-do-not-track="true"
              strategy="afterInteractive"
              nonce={nonce}
            />
          ) : null}
        </NonceProvider>
      </body>
    </html>
  );
}
