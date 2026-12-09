import { Home, Plus, Search, User } from "lucide-react";
import Link from "next/link";
import { HeaderBadges, InboxNavIcon } from "@/components/realtime/unread-badges";
import { buttonVariants } from "@/components/ui/button";
import type { CurrentUser } from "@/lib/api/server";
import { copy } from "@/lib/copy";
import { LogoutButton } from "./logout-button";
import { SearchBar } from "./search-bar";

export function SiteHeader({ me }: { me: CurrentUser | null }) {
  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur print:hidden">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4">
        <Link href="/" className="shrink-0 text-base font-semibold text-primary">
          {copy.common.appName}
        </Link>
        <SearchBar id="site-search-desktop" className="hidden flex-1 sm:block" />
        <nav aria-label="Navigasi utama" className="ml-auto flex items-center gap-1">
          {me ? (
            <>
              <Link
                href="/dashboard/products/new"
                className={buttonVariants({ size: "sm", className: "hidden sm:inline-flex" })}
              >
                <Plus aria-hidden="true" className="size-4" />
                {copy.nav.sell}
              </Link>
              <Link
                href="/account/wishlist"
                className={buttonVariants({
                  variant: "ghost",
                  size: "sm",
                  className: "hidden sm:inline-flex",
                })}
              >
                {copy.nav.wishlist}
              </Link>
              <HeaderBadges />
              {me.user.role === "admin" ? (
                <Link href="/admin" className={buttonVariants({ variant: "outline", size: "sm" })}>
                  {copy.nav.admin}
                </Link>
              ) : null}
              <Link
                href="/account/profile"
                className={buttonVariants({
                  variant: "ghost",
                  size: "sm",
                  className: "hidden sm:inline-flex",
                })}
              >
                {copy.common.account}
              </Link>
              <LogoutButton />
            </>
          ) : (
            <>
              <Link href="/login" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                {copy.common.login}
              </Link>
              <Link href="/register" className={buttonVariants({ size: "sm" })}>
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

export function MobileNav({ signedIn }: { signedIn: boolean }) {
  const items = [
    { href: "/", label: copy.common.home, icon: Home },
    { href: "/search", label: copy.catalog.searchSubmit, icon: Search },
    {
      href: signedIn ? "/dashboard/products/new" : "/login?next=/dashboard/products/new",
      label: copy.nav.sell,
      icon: Plus,
    },
    {
      href: signedIn ? "/inbox" : "/login?next=/inbox",
      label: copy.nav.inbox,
      icon: InboxNavIcon,
    },
    { href: signedIn ? "/account/profile" : "/login", label: copy.common.account, icon: User },
  ];
  return (
    <nav
      aria-label="Navigasi bawah"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] sm:hidden print:hidden"
    >
      <ul className="grid grid-cols-5">
        {items.map((item) => (
          <li key={item.label}>
            <Link href={item.href} className="flex flex-col items-center gap-0.5 py-2 text-[11px]">
              <item.icon aria-hidden="true" className="size-5" />
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
