"use client";

import { ChevronDown, type LucideIcon, Package, ShieldCheck, Store, UserRound, Wallet } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";
import { LogoutButton } from "./logout-button";
import { headerItemActiveClass, headerItemClass, NavIcon } from "./nav-item";

export type AccountMenuUser = { name: string; email: string; isAdmin: boolean };

const menuItemClass =
  "flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-foreground hover:bg-muted disabled:opacity-50";

type MenuLink = { href: string; label: string; icon: LucideIcon };

function menuLinks(isAdmin: boolean): MenuLink[] {
  const links: MenuLink[] = [
    { href: "/account/profile", label: copy.nav.profile, icon: UserRound },
    { href: "/account/orders", label: copy.nav.myOrders, icon: Package },
    { href: "/dashboard/products", label: copy.nav.myListings, icon: Store },
    { href: "/account/wallet", label: copy.nav.wallet, icon: Wallet },
  ];
  if (isAdmin) links.push({ href: "/admin", label: copy.nav.admin, icon: ShieldCheck });
  return links;
}

export function AccountMenu({ user, active }: { user: AccountMenuUser; active: boolean }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const handlePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) setOpen(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", handlePointer);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handlePointer);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label={copy.nav.accountMenu}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className={cn(headerItemClass, (active || open) && headerItemActiveClass)}
      >
        <NavIcon icon={UserRound} />
        <ChevronDown aria-hidden="true" className="size-3.5 sm:hidden" />
        <span className="hidden items-center gap-0.5 text-[11px] font-medium leading-none sm:flex">
          {copy.common.account}
          <ChevronDown aria-hidden="true" className="size-3" />
        </span>
      </button>
      <div
        id={panelId}
        hidden={!open}
        className="absolute right-0 top-full z-40 mt-2 w-60 rounded-lg border border-border bg-background p-1 shadow-lg"
      >
        <div className="mb-1 border-b border-border px-3 pb-2 pt-1.5">
          <p className="truncate text-sm font-medium">{user.name}</p>
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
        </div>
        <ul>
          {menuLinks(user.isAdmin).map((link) => (
            <li key={link.href}>
              <Link href={link.href} className={menuItemClass} onClick={() => setOpen(false)}>
                <link.icon aria-hidden="true" className="size-4 text-muted-foreground" />
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-1 border-t border-border pt-1">
          <LogoutButton className={menuItemClass} />
        </div>
      </div>
    </div>
  );
}
