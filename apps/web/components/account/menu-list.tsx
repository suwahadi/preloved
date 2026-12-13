import { ChevronRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const menuRowClass =
  "flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left text-sm transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none";

export function MenuGroup({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="overflow-hidden rounded-xl border border-border bg-background">
      <ul className="divide-y divide-border">{children}</ul>
    </section>
  );
}

export function MenuIcon({
  icon: Icon,
  tone = "default",
}: {
  icon: LucideIcon;
  tone?: "default" | "danger";
}) {
  return (
    <span
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-full",
        tone === "danger" ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary",
      )}
    >
      <Icon aria-hidden="true" className="size-[18px]" />
    </span>
  );
}

export function MenuText({ label, hint, tone }: { label: string; hint?: string; tone?: "danger" }) {
  return (
    <span className="flex min-w-0 flex-1 flex-col">
      <span className={cn("truncate font-medium", tone === "danger" && "text-destructive")}>{label}</span>
      {hint ? <span className="truncate text-xs text-muted-foreground">{hint}</span> : null}
    </span>
  );
}

export function MenuLink({
  href,
  icon,
  label,
  hint,
  value,
  tone,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  hint?: string;
  value?: string;
  tone?: "danger";
}) {
  return (
    <li>
      <Link href={href} className={menuRowClass}>
        <MenuIcon icon={icon} tone={tone === "danger" ? "danger" : "default"} />
        <MenuText label={label} hint={hint} tone={tone} />
        {value ? <span className="shrink-0 font-semibold tabular-nums">{value}</span> : null}
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}
