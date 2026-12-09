import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { CountBadge } from "@/components/realtime/unread-badges";
import { cn } from "@/lib/utils";

export const headerItemClass =
  "relative flex h-11 min-w-11 items-center justify-center gap-1 rounded-md px-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:min-w-16 sm:flex-col";

export const headerItemActiveClass = "text-primary hover:text-primary";

export const headerLabelClass = "hidden text-[11px] font-medium leading-none sm:block";

export function NavIcon({ icon: Icon, count = 0 }: { icon: LucideIcon; count?: number }) {
  return (
    <span className="relative flex">
      <Icon aria-hidden="true" className="size-5" strokeWidth={1.75} />
      <CountBadge count={count} />
    </span>
  );
}

export function HeaderNavLink({
  href,
  icon,
  label,
  active,
  count,
  ariaLabel,
  className,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  active: boolean;
  count?: number;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      aria-label={ariaLabel}
      aria-current={active ? "page" : undefined}
      className={cn(headerItemClass, active && headerItemActiveClass, className)}
    >
      <NavIcon icon={icon} count={count} />
      <span className={headerLabelClass}>{label}</span>
    </Link>
  );
}
