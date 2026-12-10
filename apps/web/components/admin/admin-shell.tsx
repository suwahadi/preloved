import { ChevronRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Children, cloneElement, isValidElement, type ReactNode } from "react";
import { AdminNavigation, type AdminPath } from "@/components/admin/admin-nav";
import { FilterSelect } from "@/components/admin/filter-select";
import { Pagination } from "@/components/catalog/pagination";
import { Button } from "@/components/ui/button";
import { filterPillClass, filterRowClass } from "@/components/ui/filter-pills";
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
    <div className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[220px_1fr] lg:gap-8 lg:py-8">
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
  label,
  selectLabel,
}: {
  path: string;
  param: string;
  options: ReadonlyArray<{ value: string | null; label: string }>;
  active: string | null;
  extra?: Record<string, string>;
  label?: string;
  selectLabel?: string;
}) {
  const items = options.map((option) => {
    const params = new URLSearchParams(extra);
    if (option.value) params.set(param, option.value);
    const query = params.toString();
    return {
      key: option.value ?? "all",
      href: query ? `${path}?${query}` : path,
      label: option.label,
      selected: option.value === active,
    };
  });
  const links = (
    <nav aria-label={label ?? adminCopy.common.filter} className={cn(filterRowClass, label && "min-w-0")}>
      {items.map((item) => (
        <Link
          key={item.key}
          href={item.href}
          aria-current={item.selected ? "page" : undefined}
          className={filterPillClass(item.selected)}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
  const desktop = label ? (
    <div
      className={cn(
        "flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3",
        selectLabel && "max-sm:hidden",
      )}
    >
      <span className="text-xs font-medium text-muted-foreground sm:w-16 sm:shrink-0">{label}</span>
      {links}
    </div>
  ) : selectLabel ? (
    <div className="max-sm:hidden">{links}</div>
  ) : (
    links
  );
  if (!selectLabel) return desktop;
  return (
    <>
      {desktop}
      <FilterSelect
        id={`filter-${param}`}
        label={selectLabel}
        options={items}
        selected={items.find((item) => item.selected)?.href ?? ""}
        className="min-w-0 sm:hidden"
      />
    </>
  );
}

export function FilterGroup({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-6 max-sm:grid max-sm:grid-cols-2 max-sm:gap-3">{children}</div>;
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

type CellProps = { children?: ReactNode; className?: string; label?: string; lead?: boolean };
type RowProps = { children?: ReactNode; className?: string };

const mobileRowClass =
  "max-sm:flex max-sm:flex-col max-sm:gap-1.5 max-sm:rounded-lg max-sm:border max-sm:border-border max-sm:p-3";

function labelRows(rows: ReactNode, head: ReadonlyArray<string>): ReactNode {
  return Children.map(rows, (row) => {
    if (!isValidElement<RowProps>(row) || row.type !== "tr") return row;
    let position = 0;
    const cells = Children.map(row.props.children, (cell) => {
      if (!isValidElement<CellProps>(cell) || cell.type !== Cell) return cell;
      const index = position;
      position += 1;
      return cloneElement(cell, index === 0 ? { lead: true } : { label: head[index] ?? "" });
    });
    return cloneElement(row, { className: cn(mobileRowClass, row.props.className) }, cells);
  });
}

export function DataTable({
  head,
  children,
  fit = false,
  stack = true,
  className,
}: {
  head: ReadonlyArray<string>;
  children: ReactNode;
  fit?: boolean;
  stack?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-lg border border-border",
        stack ? "max-sm:rounded-none max-sm:border-0 sm:overflow-x-auto" : "overflow-x-auto",
        className,
      )}
    >
      <table
        className={cn(
          "w-full text-left text-sm",
          stack && "max-sm:block",
          !fit && (stack ? "sm:min-w-[44rem]" : "min-w-[44rem]"),
        )}
      >
        <thead className={cn("bg-muted text-xs text-muted-foreground", stack && "max-sm:sr-only")}>
          <tr>
            {head.map((label) => (
              <th key={label} scope="col" className="px-3 py-2 font-medium">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody
          className={cn(
            "divide-y divide-border",
            stack && "max-sm:flex max-sm:flex-col max-sm:gap-2 max-sm:divide-y-0",
          )}
        >
          {stack ? labelRows(children, head) : children}
        </tbody>
      </table>
    </div>
  );
}

export function Cell({ children, className, label, lead = false }: CellProps) {
  return (
    <td
      data-label={label}
      className={cn(
        "px-3 py-2 align-top",
        (lead || label !== undefined) && "max-sm:p-0 max-sm:whitespace-normal",
        lead && "max-sm:border-b max-sm:border-border max-sm:pb-2",
        label !== undefined &&
          "max-sm:grid max-sm:grid-cols-[7.5rem_minmax(0,1fr)] max-sm:gap-x-3 max-sm:before:text-muted-foreground max-sm:before:content-[attr(data-label)] max-sm:has-[>div:empty]:hidden",
        className,
      )}
    >
      {label === undefined ? children : <div className="min-w-0 break-words">{children}</div>}
    </td>
  );
}

export function MobileCards({ children }: { children: ReactNode }) {
  return <ul className="flex flex-col gap-2 sm:hidden">{children}</ul>;
}

export function MobileCard({
  href,
  title,
  badges,
  children,
}: {
  href: string;
  title: ReactNode;
  badges?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <li>
      <Link
        href={href}
        className="flex items-center gap-2 rounded-lg border border-border bg-background p-3 text-sm transition-colors hover:bg-muted active:bg-muted"
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex items-start justify-between gap-2">
            <span className="min-w-0 break-words font-medium">{title}</span>
            {badges ? <span className="flex shrink-0 flex-wrap justify-end gap-1">{badges}</span> : null}
          </div>
          {children}
        </div>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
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

export type PartySummary = { id: string; name: string; email: string; username?: string | null };

export function PartyLink({ party }: { party: PartySummary }) {
  return (
    <Link href={`/admin/users/${party.id}`} className="group flex flex-col">
      <span className="group-hover:underline">{party.name}</span>
      <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
        {party.email}
        {party.username ? <span className="whitespace-nowrap"> · @{party.username}</span> : null}
      </span>
    </Link>
  );
}

export function DefinitionList({ items }: { items: ReadonlyArray<{ label: string; value: ReactNode }> }) {
  return (
    <dl className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-x-4">
      {items.map((item) => (
        <div key={item.label} className="contents">
          <dt className="text-muted-foreground">{item.label}</dt>
          <dd className="min-w-0 break-words">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
