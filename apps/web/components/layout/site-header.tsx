import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import type { CurrentUser } from "@/lib/api/server";
import { copy } from "@/lib/copy";
import { HeaderNav } from "./header-nav";
import { SearchBar } from "./search-bar";

export { MobileNav } from "./mobile-nav";

export function SiteHeader({ me }: { me: CurrentUser | null }) {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur print:hidden">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4">
        <Link href="/" className="shrink-0 text-base font-semibold text-primary">
          {copy.common.appName}
        </Link>
        <SearchBar id="site-search-desktop" className="hidden flex-1 sm:block" />
        <nav aria-label={copy.nav.mainNavigation} className="ml-auto flex items-center gap-0.5">
          {me ? (
            <HeaderNav
              user={{ name: me.user.name, email: me.user.email, isAdmin: me.user.role === "admin" }}
            />
          ) : (
            <>
              <Link
                href="/login"
                className={buttonVariants({ variant: "ghost", className: "h-9 rounded-full px-4" })}
              >
                {copy.common.login}
              </Link>
              <Link href="/register" className={buttonVariants({ className: "h-9 rounded-full px-4" })}>
                {copy.common.register}
              </Link>
            </>
          )}
        </nav>
      </div>
      <div className="px-4 pb-2 sm:hidden">
        <SearchBar id="site-search-mobile" />
      </div>
    </header>
  );
}
