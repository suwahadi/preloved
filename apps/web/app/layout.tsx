import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { AccountBanners } from "@/components/account/account-banners";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { NonceProvider } from "@/components/providers/nonce-provider";
import { getCurrentUser } from "@/lib/api/server";
import { copy } from "@/lib/copy";
import { publicEnv } from "@/lib/env";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.appUrl),
  title: { default: copy.common.appName, template: `%s · ${copy.common.appName}` },
  description: copy.common.tagline,
  openGraph: { siteName: copy.common.appName, locale: "id_ID", type: "website" },
};

export const viewport: Viewport = {
  themeColor: "#1f7a5a",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [headerStore, me] = await Promise.all([headers(), getCurrentUser()]);
  const nonce = headerStore.get("x-nonce") ?? undefined;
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
          <SiteHeader me={me} />
          <AccountBanners me={me} />
          <main id="main" className="flex-1">
            {children}
          </main>
          <SiteFooter />
        </NonceProvider>
      </body>
    </html>
  );
}
