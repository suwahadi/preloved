"use client";

import { Bell, Heart, MessageCircle, Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useEventStreamContext, useUnreadCounts } from "@/components/realtime/event-stream";
import { buttonVariants } from "@/components/ui/button";
import { copy } from "@/lib/copy";
import { activeNavKey, type NavMatcher } from "@/lib/navigation";
import { AccountMenu, type AccountMenuUser } from "./account-menu";
import { HeaderNavLink } from "./nav-item";

type HeaderKey = "sell" | "wishlist" | "inbox" | "notifications" | "account";

const headerMatchers: ReadonlyArray<NavMatcher<HeaderKey>> = [
  { key: "sell", prefixes: ["/dashboard/products/new"] },
  { key: "wishlist", prefixes: ["/account/wishlist"] },
  { key: "inbox", prefixes: ["/inbox"] },
  { key: "notifications", prefixes: ["/notifications"] },
  { key: "account", prefixes: ["/account", "/dashboard", "/admin"] },
];

export function HeaderNav({ user }: { user: AccountMenuUser }) {
  const { refreshCounts } = useEventStreamContext();
  const counts = useUnreadCounts();
  const pathname = usePathname();
  useEffect(() => {
    if (pathname) refreshCounts();
  }, [pathname, refreshCounts]);
  const active = activeNavKey(pathname, headerMatchers);
  return (
    <>
      <Link
        href="/dashboard/products/new"
        aria-current={active === "sell" ? "page" : undefined}
        className={buttonVariants({ className: "mr-1 hidden h-9 gap-1.5 rounded-full px-4 sm:inline-flex" })}
      >
        <Plus aria-hidden="true" className="size-4" strokeWidth={2.5} />
        {copy.nav.sell}
      </Link>
      <HeaderNavLink
        href="/account/wishlist"
        icon={Heart}
        label={copy.nav.wishlist}
        active={active === "wishlist"}
        className="hidden sm:flex"
      />
      <HeaderNavLink
        href="/inbox"
        icon={MessageCircle}
        label={copy.nav.inbox}
        ariaLabel={copy.notifications.inbox(counts.conversations)}
        count={counts.conversations}
        active={active === "inbox"}
        className="hidden sm:flex"
      />
      <HeaderNavLink
        href="/notifications"
        icon={Bell}
        label={copy.nav.notifications}
        ariaLabel={copy.notifications.bell(counts.notifications)}
        count={counts.notifications}
        active={active === "notifications"}
      />
      <AccountMenu user={user} active={active === "account"} />
    </>
  );
}
