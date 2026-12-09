"use client";

import {
  Ban,
  Banknote,
  Calculator,
  Download,
  FileText,
  Flag,
  FolderTree,
  LayoutDashboard,
  type LucideIcon,
  Menu,
  PackageSearch,
  Palette,
  Ruler,
  Scale,
  ScrollText,
  Settings,
  Shapes,
  ShoppingBag,
  Star,
  Tag,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { type KeyboardEvent, useCallback, useEffect, useId, useRef, useState } from "react";
import { adminCopy } from "@/lib/copy/admin";
import { cn } from "@/lib/utils";

const nav = adminCopy.nav;

const adminGroups = [
  {
    label: nav.groups.overview,
    links: [{ href: "/admin", label: nav.dashboard, icon: LayoutDashboard }],
  },
  {
    label: nav.groups.transactions,
    links: [
      { href: "/admin/withdrawals", label: nav.withdrawals, icon: Banknote },
      { href: "/admin/disputes", label: nav.disputes, icon: Scale },
      { href: "/admin/orders", label: nav.orders, icon: ShoppingBag },
      { href: "/admin/reconciliation", label: nav.reconciliation, icon: Calculator },
    ],
  },
  {
    label: nav.groups.moderation,
    links: [
      { href: "/admin/products", label: nav.products, icon: PackageSearch },
      { href: "/admin/users", label: nav.users, icon: Users },
      { href: "/admin/reports", label: nav.reports, icon: Flag },
      { href: "/admin/reviews", label: nav.reviews, icon: Star },
      { href: "/admin/keywords", label: nav.keywords, icon: Ban },
    ],
  },
  {
    label: nav.groups.masterData,
    links: [
      { href: "/admin/brands", label: nav.brands, icon: Tag },
      { href: "/admin/categories", label: nav.categories, icon: FolderTree },
      { href: "/admin/styles", label: nav.styles, icon: Shapes },
      { href: "/admin/sizes", label: nav.sizes, icon: Ruler },
      { href: "/admin/colors", label: nav.colors, icon: Palette },
    ],
  },
  {
    label: nav.groups.system,
    links: [
      { href: "/admin/legal", label: nav.legal, icon: FileText },
      { href: "/admin/audit-logs", label: nav.auditLogs, icon: ScrollText },
      { href: "/admin/exports", label: nav.exports, icon: Download },
      { href: "/admin/settings", label: nav.settings, icon: Settings },
    ],
  },
] as const satisfies ReadonlyArray<{
  label: string;
  links: ReadonlyArray<{ href: string; label: string; icon: LucideIcon }>;
}>;

export type AdminPath = (typeof adminGroups)[number]["links"][number]["href"];

type AdminLink = { href: AdminPath; label: string; icon: LucideIcon };

const allLinks: ReadonlyArray<AdminLink> = adminGroups.flatMap(
  (group): ReadonlyArray<AdminLink> => group.links,
);

export function adminPathFor(pathname: string): AdminPath {
  let best: AdminPath = "/admin";
  for (const link of allLinks) {
    const matches = pathname === link.href || pathname.startsWith(`${link.href}/`);
    if (matches && link.href.length > best.length) best = link.href;
  }
  return best;
}

function NavList({ active, onNavigate }: { active: AdminPath; onNavigate?: () => void }) {
  return (
    <div className="flex flex-col gap-5">
      {adminGroups.map((group) => (
        <div key={group.label}>
          <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            {group.label}
          </p>
          <ul className="flex flex-col gap-0.5">
            {group.links.map((link) => {
              const isActive = link.href === active;
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    onClick={onNavigate}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm text-foreground/80 transition-colors hover:bg-muted hover:text-foreground",
                      isActive &&
                        "bg-primary/10 font-medium text-primary hover:bg-primary/10 hover:text-primary",
                    )}
                  >
                    <link.icon aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.75} />
                    <span className="truncate">{link.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

function focusableIn(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"));
}

function revealActive(container: HTMLElement | null) {
  const item = container?.querySelector<HTMLElement>('[aria-current="page"]');
  if (!container || !item) return;
  const box = container.getBoundingClientRect();
  const target = item.getBoundingClientRect();
  if (target.top >= box.top && target.bottom <= box.bottom) return;
  container.scrollTop += target.top - box.top - (box.height - target.height) / 2;
}

export function AdminNavigation({ active }: { active: AdminPath }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const asideRef = useRef<HTMLElement>(null);
  const drawerNavRef = useRef<HTMLElement>(null);
  const titleId = useId();
  const current = allLinks.find((link) => link.href === active);

  const close = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (active) revealActive(asideRef.current);
  }, [active]);

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    revealActive(drawerNavRef.current);
    closeRef.current?.focus({ preventScroll: true });
    const handleResize = () => {
      if (window.matchMedia("(min-width: 1024px)").matches) setOpen(false);
    };
    window.addEventListener("resize", handleResize);
    return () => {
      root.style.overflow = previous;
      window.removeEventListener("resize", handleResize);
    };
  }, [open]);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
      return;
    }
    if (event.key !== "Tab") return;
    const items = focusableIn(panelRef.current);
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <>
      <aside
        ref={asideRef}
        className="hidden lg:sticky lg:top-14 lg:-mt-8 lg:block lg:max-h-[calc(100dvh-3.5rem)] lg:self-start lg:overflow-y-auto lg:overscroll-contain lg:py-8 lg:pr-1 lg:[scrollbar-width:thin]"
      >
        <nav aria-label={nav.label}>
          <NavList active={active} />
        </nav>
      </aside>

      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-3 rounded-lg border border-border bg-background px-3 py-2.5 text-left text-sm shadow-sm hover:bg-muted lg:hidden"
      >
        <Menu aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <span className="text-muted-foreground">{nav.label}</span>
          {current ? (
            <>
              <span aria-hidden="true" className="text-muted-foreground">
                /
              </span>
              <span className="flex min-w-0 items-center gap-1.5 font-medium text-primary">
                <current.icon aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.75} />
                <span className="truncate">{current.label}</span>
              </span>
            </>
          ) : null}
        </span>
        <span className="sr-only">{nav.open}</span>
      </button>

      <div
        className={cn(
          "fixed inset-0 z-50 lg:hidden",
          open ? "visible" : "invisible transition-[visibility] duration-200 motion-reduce:transition-none",
        )}
        inert={!open}
        aria-hidden={!open}
      >
        <div
          aria-hidden="true"
          onClick={close}
          className={cn(
            "absolute inset-0 bg-foreground/40 transition-opacity duration-200 ease-out motion-reduce:transition-none",
            open ? "opacity-100" : "opacity-0",
          )}
        />
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          onKeyDown={handleKeyDown}
          className={cn(
            "absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-background shadow-xl transition-transform duration-200 ease-out motion-reduce:transition-none",
            open ? "translate-x-0" : "-translate-x-full",
          )}
        >
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
            <p id={titleId} className="text-base font-semibold">
              {nav.label}
            </p>
            <button
              ref={closeRef}
              type="button"
              onClick={close}
              aria-label={nav.close}
              className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X aria-hidden="true" className="size-5" />
            </button>
          </div>
          <nav
            ref={drawerNavRef}
            aria-label={nav.label}
            className="flex-1 overflow-y-auto overscroll-contain px-2 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
          >
            <NavList active={active} onNavigate={() => setOpen(false)} />
          </nav>
        </div>
      </div>
    </>
  );
}
