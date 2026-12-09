import Link from "next/link";
import type { ReactNode } from "react";
import { Pagination } from "@/components/catalog/pagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { adminCopy } from "@/lib/copy/admin";
import { cn } from "@/lib/utils";

const adminLinks = [
  { href: "/admin", label: adminCopy.nav.dashboard },
  { href: "/admin/withdrawals", label: adminCopy.nav.withdrawals },
  { href: "/admin/disputes", label: adminCopy.nav.disputes },
  { href: "/admin/orders", label: adminCopy.nav.orders },
  { href: "/admin/products", label: adminCopy.nav.products },
  { href: "/admin/users", label: adminCopy.nav.users },
  { href: "/admin/reports", label: adminCopy.nav.reports },
  { href: "/admin/reviews", label: adminCopy.nav.reviews },
  { href: "/admin/brands", label: adminCopy.nav.brands },
  { href: "/admin/categories", label: adminCopy.nav.categories },
  { href: "/admin/styles", label: adminCopy.nav.styles },
  { href: "/admin/sizes", label: adminCopy.nav.sizes },
  { href: "/admin/colors", label: adminCopy.nav.colors },
  { href: "/admin/keywords", label: adminCopy.nav.keywords },
  { href: "/admin/legal", label: adminCopy.nav.legal },
  { href: "/admin/reconciliation", label: adminCopy.nav.reconciliation },
  { href: "/admin/audit-logs", label: adminCopy.nav.auditLogs },
  { href: "/admin/exports", label: adminCopy.nav.exports },
  { href: "/admin/settings", label: adminCopy.nav.settings },
] as const;

export type AdminPath = (typeof adminLinks)[number]["href"];

export function AdminShell({
  active,
  title,
  actions,
  children,
}: {
  active: AdminPath;
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 lg:grid-cols-[200px_1fr]">
      <nav
        aria-label={adminCopy.nav.label}
        className="flex gap-1 overflow-x-auto border-b border-border pb-2 lg:flex-col lg:border-0"
      >
        {adminLinks.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            aria-current={link.href === active ? "page" : undefined}
            className={cn(
              "whitespace-nowrap rounded-md px-3 py-1.5 text-sm hover:bg-muted",
              link.href === active && "bg-muted font-medium",
            )}
          >
            {link.label}
          </Link>
        ))}
      </nav>
      <div className="flex min-w-0 flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold">{title}</h1>
          {actions}
        </div>
        {children}
      </div>
    </div>
  );
}

export function FilterLinks({
  path,
  param,
  options,
  active,
  extra = {},
}: {
  path: string;
  param: string;
  options: ReadonlyArray<{ value: string | null; label: string }>;
  active: string | null;
  extra?: Record<string, string>;
}) {
  return (
    <nav
      aria-label={adminCopy.common.filter}
      className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
    >
      {options.map((option) => {
        const params = new URLSearchParams(extra);
        if (option.value) params.set(param, option.value);
        const query = params.toString();
        const selected = option.value === active;
        return (
          <Link
            key={option.value ?? "all"}
            href={query ? `${path}?${query}` : path}
            aria-current={selected ? "page" : undefined}
            className={cn(
              "shrink-0 whitespace-nowrap rounded-full border border-border px-3 py-1 text-sm hover:bg-muted",
              selected && "border-primary bg-primary text-primary-foreground hover:bg-primary",
            )}
          >
            {option.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function SearchForm({
  path,
  value,
  placeholder,
  hidden = {},
}: {
  path: string;
  value: string | null;
  placeholder: string;
  hidden?: Record<string, string>;
}) {
  return (
    <form action={path} method="get" className="flex max-w-xl gap-2">
      {Object.entries(hidden).map(([name, hiddenValue]) => (
        <input key={name} type="hidden" name={name} value={hiddenValue} />
      ))}
      <label htmlFor="admin-search" className="sr-only">
        {adminCopy.common.search}
      </label>
      <Input id="admin-search" name="q" type="search" defaultValue={value ?? ""} placeholder={placeholder} />
      <Button type="submit" variant="outline">
        {adminCopy.common.search}
      </Button>
    </form>
  );
}

export function AdminPagination({
  path,
  page,
  totalPages,
  extra,
}: {
  path: string;
  page: number;
  totalPages: number;
  extra: Record<string, string>;
}) {
  return <Pagination path={path} query={{}} page={page} totalPages={totalPages} extraParams={extra} />;
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}

export function DataTable({ head, children }: { head: ReadonlyArray<string>; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full min-w-[44rem] text-left text-sm">
        <thead className="bg-muted text-xs text-muted-foreground">
          <tr>
            {head.map((label) => (
              <th key={label} scope="col" className="px-3 py-2 font-medium">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">{children}</tbody>
      </table>
    </div>
  );
}

export function Cell({ children, className }: { children: ReactNode; className?: string }) {
  return <td className={cn("px-3 py-2 align-top", className)}>{children}</td>;
}

export function StatGrid({ items }: { items: ReadonlyArray<{ label: string; value: ReactNode }> }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="rounded-lg border border-border p-3">
          <dt className="text-xs text-muted-foreground">{item.label}</dt>
          <dd className="mt-1 text-lg font-semibold">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Section({
  title,
  children,
  actions,
}: {
  title: string;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function StatusPill({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "good" | "warn" | "bad";
}) {
  return (
    <span
      className={cn(
        "inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium",
        tone === "neutral" && "bg-muted text-foreground",
        tone === "good" && "bg-success text-success-foreground",
        tone === "warn" && "bg-warning text-warning-foreground",
        tone === "bad" && "bg-destructive text-destructive-foreground",
      )}
    >
      {children}
    </span>
  );
}

export function DefinitionList({ items }: { items: ReadonlyArray<{ label: string; value: ReactNode }> }) {
  return (
    <dl className="grid grid-cols-[minmax(120px,auto)_1fr] gap-x-4 gap-y-1.5 text-sm">
      {items.map((item) => (
        <div key={item.label} className="contents">
          <dt className="text-muted-foreground">{item.label}</dt>
          <dd className="min-w-0 break-words">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
