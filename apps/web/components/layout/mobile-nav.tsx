"use client";

import { Home, type LucideIcon, MessageCircle, Plus, Search, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useUnreadCounts } from "@/components/realtime/event-stream";
import { copy } from "@/lib/copy";
import { useReturnPath } from "@/lib/hooks/use-return-path";
import { activeNavKey, type NavMatcher, welcomeHref } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { NavIcon } from "./nav-item";

type MobileKey = "home" | "search" | "sell" | "inbox" | "account";

type MobileItem = NavMatcher<MobileKey> & { href: string; label: string; icon: LucideIcon };

function mobileItems(signedIn: boolean, returnPath: string): MobileItem[] {
  const guarded = (path: string) => (signedIn ? path : welcomeHref(path));
  return [
    { key: "home", href: "/", label: copy.common.home, icon: Home, prefixes: ["/"] },
    {
      key: "search",
      href: "/search",
      label: copy.catalog.searchSubmit,
      icon: Search,
      prefixes: ["/search", "/categories", "/brands"],
    },
    {
      key: "sell",
      href: guarded("/dashboard/products/new"),
      label: copy.nav.sell,
      icon: Plus,
      prefixes: ["/dashboard/products/new"],
    },
    {
      key: "inbox",
      href: guarded("/inbox"),
      label: copy.nav.inbox,
      icon: MessageCircle,
      prefixes: ["/inbox"],
    },
    {
      key: "account",
      href: signedIn ? "/account" : welcomeHref(returnPath),
      label: copy.common.account,
      icon: UserRound,
      prefixes: ["/account", "/dashboard", "/notifications", "/welcome", "/login", "/register"],
    },
  ];
}

export function MobileNav({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname();
  const returnPath = useReturnPath();
  const counts = useUnreadCounts();
  const items = mobileItems(signedIn, returnPath);
  const active = activeNavKey(pathname, items);
  return (
    <nav
      aria-label={copy.nav.bottomNavigation}
      data-site-chrome=""
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] sm:hidden print:hidden"
    >
      <ul className="grid grid-cols-5">
        {items.map((item) => {
          const isActive = item.key === active;
          return (
            <li key={item.key}>
              <Link
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-1 pb-1.5 pt-2 text-[11px] font-medium leading-none text-muted-foreground",
                  isActive && "text-primary",
                )}
              >
                {item.key === "sell" ? (
                  <span className="-mt-4 flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md ring-4 ring-background">
                    <Plus aria-hidden="true" className="size-5" strokeWidth={2.5} />
                  </span>
                ) : (
                  <NavIcon icon={item.icon} count={item.key === "inbox" ? counts.conversations : 0} />
                )}
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
