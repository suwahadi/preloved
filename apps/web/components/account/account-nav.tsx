import Link from "next/link";
import type { ReactNode } from "react";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";

export const accountLinks = [
  { href: "/account/orders", label: copy.nav.myOrders },
  { href: "/account/wallet", label: copy.nav.wallet },
  { href: "/account/bank-accounts", label: copy.nav.bankAccounts },
  { href: "/account/profile", label: copy.nav.profile },
  { href: "/account/addresses", label: copy.nav.addresses },
  { href: "/account/wishlist", label: copy.nav.wishlist },
  { href: "/account/following", label: copy.nav.following },
  { href: "/account/security", label: copy.nav.security },
  { href: "/account/notifications", label: copy.nav.notificationSettings },
  { href: "/account/blocked-users", label: copy.nav.blockedUsers },
  { href: "/account/delete", label: copy.nav.deleteAccount },
] as const;

export const dashboardLinks = [
  { href: "/dashboard/orders", label: copy.nav.incomingOrders },
  { href: "/dashboard/products", label: copy.nav.myListings },
  { href: "/dashboard/products/new", label: copy.dashboard.newListing },
  { href: "/dashboard/reviews", label: copy.nav.reviews },
  { href: "/dashboard/vacation", label: copy.nav.vacation },
] as const;

export type AccountPath = (typeof accountLinks)[number]["href"];
export type DashboardPath = (typeof dashboardLinks)[number]["href"];

export function activeLink(links: ReadonlyArray<{ href: string }>, pathname: string): string {
  let best = "";
  for (const link of links) {
    const matches = pathname === link.href || pathname.startsWith(`${link.href}/`);
    if (matches && link.href.length > best.length) best = link.href;
  }
  return best;
}

export function SideNav({
  label,
  links,
  active,
}: {
  label: string;
  links: ReadonlyArray<{ href: string; label: string }>;
  active: string;
}) {
  return (
    <nav
      aria-label={label}
      className="flex gap-2 overflow-x-auto border-b border-border pb-2 sm:flex-col sm:border-0"
    >
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          aria-current={link.href === active ? "page" : undefined}
          className={cn(
            "whitespace-nowrap rounded-md px-3 py-2 text-sm hover:bg-muted",
            link.href === active && "bg-muted font-medium",
          )}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}

export function ShellFrame({ nav, children, wide }: { nav: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <div
      className={cn(
        "mx-auto grid gap-6 px-4 py-8 sm:grid-cols-[200px_1fr]",
        wide ? "max-w-6xl" : "max-w-5xl",
      )}
    >
      {nav}
      <div className="flex min-w-0 flex-col gap-6">{children}</div>
    </div>
  );
}

function Shell({
  nav,
  title,
  actions,
  children,
  wide,
}: {
  nav: ReactNode;
  title: string;
  actions?: ReactNode;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <ShellFrame nav={nav} wide={wide}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {actions}
      </div>
      {children}
    </ShellFrame>
  );
}

export function AccountShell({
  active,
  title,
  children,
  wide,
}: {
  active: AccountPath;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <Shell nav={<SideNav label="Menu akun" links={accountLinks} active={active} />} title={title} wide={wide}>
      {children}
    </Shell>
  );
}

export function DashboardShell({
  active,
  title,
  actions,
  children,
}: {
  active: DashboardPath | null;
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Shell
      nav={<SideNav label="Menu penjual" links={dashboardLinks} active={active ?? ""} />}
      title={title}
      actions={actions}
      wide
    >
      {children}
    </Shell>
  );
}
