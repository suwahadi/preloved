import { formatRupiah } from "@preloved/shared";
import {
  ChevronRight,
  Heart,
  Package,
  Settings,
  ShoppingBag,
  Star,
  Store,
  UserCheck,
  Wallet,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DesktopRedirect, ShareShopRow, VacationToggleRow } from "@/components/account/hub-actions";
import { MenuGroup, MenuLink } from "@/components/account/menu-list";
import { Avatar } from "@/components/catalog/avatar";
import { buttonVariants } from "@/components/ui/button";
import { loadWallet } from "@/lib/api/finance";
import { getCurrentUser } from "@/lib/api/server";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: copy.hub.title,
  robots: { index: false, follow: false },
};

const text = copy.hub;

export default async function AccountHubPage() {
  const me = await getCurrentUser();
  if (!me) redirect("/login?next=/account");
  const wallet = await loadWallet().catch(() => null);
  const user = me.user;
  const vacationActive =
    user.vacation_ends_at !== null && new Date(user.vacation_ends_at).getTime() > Date.now();
  const profileHref = user.username ? `/sellers/${user.username}` : "/account/profile";
  return (
    <div className="mx-auto w-full max-w-xl px-4 py-6">
      <DesktopRedirect to="/account/profile" query="(min-width: 64rem)" />
      <p className="hidden text-sm lg:block">
        <Link href="/account/profile" className="text-primary hover:underline">
          {text.desktopRedirect}
        </Link>
      </p>
      <div className="flex flex-col gap-4 lg:hidden">
        <h1 className="text-2xl font-semibold">{text.title}</h1>
        <Link
          href={profileHref}
          className="flex items-center gap-3 rounded-xl border border-border bg-background p-4 transition-colors hover:bg-muted"
        >
          <Avatar name={user.name} url={user.avatar_url} size={56} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-base font-semibold">{user.name}</span>
            <span className="truncate text-sm text-muted-foreground">
              {user.username ? text.viewProfile : text.setUsername}
            </span>
          </span>
          <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
        </Link>
        <section
          aria-labelledby="hub-sell"
          className="relative flex items-center gap-4 overflow-hidden rounded-xl bg-primary p-4 text-primary-foreground"
        >
          <ShoppingBag
            aria-hidden="true"
            strokeWidth={1.25}
            className="pointer-events-none absolute -right-3 -bottom-5 size-28 opacity-15"
          />
          <div className="relative flex min-w-0 flex-1 flex-col gap-0.5">
            <h2 id="hub-sell" className="text-base font-semibold">
              {text.sellTitle}
            </h2>
            <p className="text-sm text-primary-foreground/85">{text.sellBody}</p>
          </div>
          <Link
            href="/dashboard/products/new"
            className={cn(
              buttonVariants({ size: "sm" }),
              "relative shrink-0 bg-background px-5 text-primary hover:bg-background/90",
            )}
          >
            {text.sellAction}
          </Link>
        </section>
        <MenuGroup label={copy.memberNav.groups.shopping}>
          <MenuLink href="/account/wishlist" icon={Heart} label={copy.nav.wishlist} />
          <MenuLink
            href="/account/wallet"
            icon={Wallet}
            label={copy.nav.wallet}
            value={wallet ? formatRupiah(wallet.available) : undefined}
          />
          <MenuLink href="/account/orders" icon={Package} label={copy.orders.title} />
          <MenuLink href="/account/following" icon={UserCheck} label={copy.nav.following} />
        </MenuGroup>
        <MenuGroup label={copy.memberNav.groups.selling}>
          <MenuLink href="/dashboard/products" icon={Store} label={copy.nav.myListings} />
          <MenuLink href="/dashboard/reviews" icon={Star} label={copy.nav.reviews} />
          {user.username ? <ShareShopRow username={user.username} name={user.name} /> : null}
          <VacationToggleRow
            checked={vacationActive}
            startsAt={user.vacation_starts_at}
            endsAt={user.vacation_ends_at}
          />
        </MenuGroup>
        <MenuGroup label={text.settings}>
          <MenuLink href="/account/settings" icon={Settings} label={text.settings} />
        </MenuGroup>
      </div>
    </div>
  );
}
