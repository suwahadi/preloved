import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DesktopRedirect } from "@/components/account/hub-actions";
import { GoogleLogo, googleStartUrl } from "@/components/auth/google-button";
import { WelcomeLater } from "@/components/auth/welcome-later";
import { buttonVariants } from "@/components/ui/button";
import { loadSiteInfo } from "@/lib/api/catalog";
import { getCurrentUser } from "@/lib/api/server";
import { copy } from "@/lib/copy";
import { loginHref, registerHref, safeNextPath } from "@/lib/navigation";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: copy.welcome.title, robots: { index: false, follow: true } };

const text = copy.welcome;

export default async function WelcomePage({ searchParams }: { searchParams: SearchParams }) {
  const next = safeNextPath(firstParam((await searchParams).next));
  if (await getCurrentUser()) redirect(next);
  const site = await loadSiteInfo();
  const image = site.welcome_image;
  return (
    <div data-focus-page="" className="relative isolate flex min-h-dvh flex-col overflow-hidden bg-primary">
      <DesktopRedirect to={loginHref(next)} query="(min-width: 40rem)" />
      {image ? (
        <img
          src={image.large}
          srcSet={`${image.medium} 800w, ${image.large} 1600w`}
          sizes="100vw"
          alt=""
          className="absolute inset-0 -z-10 size-full object-cover"
        />
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_20%_15%,oklch(1_0_0/0.18),transparent_55%)]"
        />
      )}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-gradient-to-b from-black/30 via-black/35 to-black/80"
      />
      <div className="flex flex-1 flex-col justify-between px-6 pt-[calc(3rem+env(safe-area-inset-top))] pb-[calc(2rem+env(safe-area-inset-bottom))] text-white">
        <div className="flex flex-col items-center gap-3 pt-10 text-center">
          <img
            src="/icons/icon.svg"
            alt=""
            width={64}
            height={64}
            className="size-16 rounded-2xl shadow-lg"
          />
          <h1 className="text-2xl font-semibold tracking-tight">{copy.common.appName}</h1>
          <p className="max-w-64 text-sm text-white/85">{text.tagline}</p>
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-col gap-3">
          <a
            href={googleStartUrl(next)}
            className={cn(
              buttonVariants({ size: "lg" }),
              "w-full gap-3 bg-white text-foreground hover:bg-white/90",
            )}
          >
            <GoogleLogo />
            {text.google}
          </a>
          <div className="flex items-center gap-3 text-xs text-white/80">
            <span className="h-px flex-1 bg-white/40" />
            {copy.common.or}
            <span className="h-px flex-1 bg-white/40" />
          </div>
          <Link
            href={registerHref(next)}
            className={cn(
              buttonVariants({ size: "lg", variant: "ghost" }),
              "w-full border border-white/80 text-white hover:bg-white/10",
            )}
          >
            {text.register}
          </Link>
          <p className="pt-2 text-center text-sm text-white/85">
            {text.haveAccount}{" "}
            <Link
              href={loginHref(next)}
              className="font-semibold text-white underline-offset-4 hover:underline"
            >
              {text.login}
            </Link>
          </p>
          <WelcomeLater className="mx-auto px-4 py-2 text-sm font-medium text-white/85 underline-offset-4 hover:underline" />
        </div>
      </div>
      <p className="sr-only sm:not-sr-only sm:absolute sm:inset-x-0 sm:top-4 sm:text-center sm:text-sm sm:text-white">
        <Link href={loginHref(next)}>{text.redirecting}</Link>
      </p>
    </div>
  );
}
