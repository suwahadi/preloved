import Link from "next/link";
import type { CurrentUser } from "@/lib/api/server";
import { copy } from "@/lib/copy";
import { GuestAuthLinks } from "./guest-auth-links";
import { HeaderNav } from "./header-nav";
import { MobileSearchToggle } from "./mobile-search-toggle";
import { SearchBar } from "./search-bar";

export { MobileNav } from "./mobile-nav";

export function SiteHeader({ me }: { me: CurrentUser | null }) {
  return (
    <header
      data-site-chrome=""
      className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur print:hidden"
    >
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4 sm:gap-4">
        <Link href="/" className="min-w-0 truncate text-base font-semibold text-primary sm:shrink-0">
          {copy.common.appName}
        </Link>
        <SearchBar id="site-search-desktop" className="hidden flex-1 sm:block" />
        <nav aria-label={copy.nav.mainNavigation} className="ml-auto flex shrink-0 items-center gap-0.5">
          <MobileSearchToggle />
          {me ? (
            <HeaderNav
              user={{ name: me.user.name, email: me.user.email, isAdmin: me.user.role === "admin" }}
            />
          ) : (
            <GuestAuthLinks />
          )}
        </nav>
      </div>
    </header>
  );
}
