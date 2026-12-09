import type { ReactNode } from "react";
import type { StatusTone } from "@/lib/status-tones";
import { cn } from "@/lib/utils";

const toneClasses: Record<StatusTone, { badge: string; dot: string }> = {
  warning: { badge: "bg-warning text-warning-foreground", dot: "bg-dot-warning" },
  info: { badge: "bg-info text-info-foreground", dot: "bg-dot-info" },
  success: { badge: "bg-success text-success-foreground", dot: "bg-dot-success" },
  danger: { badge: "bg-danger-soft text-danger-soft-foreground", dot: "bg-dot-danger" },
  neutral: { badge: "bg-muted text-muted-foreground", dot: "bg-dot-neutral" },
};

export function StatusBadge({
  tone = "neutral",
  children,
  className,
}: {
  tone?: StatusTone;
  children: ReactNode;
  className?: string;
}) {
  const classes = toneClasses[tone];
  return (
    <span
      data-tone={tone}
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium",
        classes.badge,
        className,
      )}
    >
      <span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", classes.dot)} />
      {children}
    </span>
  );
}
