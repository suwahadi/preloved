import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { AdminNavigation, type AdminPath } from "@/components/admin/admin-nav";
import { Pagination } from "@/components/catalog/pagination";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { adminCopy } from "@/lib/copy/admin";
import { cn } from "@/lib/utils";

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
    <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 lg:grid-cols-[220px_1fr] lg:gap-8 lg:py-8">
      <AdminNavigation active={active} />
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

export type StatItem = { label: string; value: ReactNode; icon?: LucideIcon };

export function StatGrid({ items }: { items: ReadonlyArray<StatItem> }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map(({ label, value, icon: Icon }) => (
        <div
          key={label}
          className={cn(
            "relative isolate min-w-0 overflow-hidden rounded-lg border border-border p-3",
            Icon && "min-h-24 pr-10",
          )}
        >
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className="mt-1 break-words text-base font-semibold sm:text-lg">
            {Icon ? (
              <Icon
                aria-hidden="true"
                strokeWidth={1.5}
                className="pointer-events-none absolute -right-2 -bottom-2 -z-10 size-14 text-foreground opacity-10"
              />
            ) : null}
            {value}
          </dd>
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

export { StatusBadge as StatusPill } from "@/components/ui/status-badge";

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
