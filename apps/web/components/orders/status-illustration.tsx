import { Check, Clock, type LucideIcon, Package, ShieldAlert, Truck, X } from "lucide-react";
import { cn } from "@/lib/utils";

export type IllustrationTone = "success" | "warning" | "danger" | "neutral";
export type IllustrationIcon = "check" | "clock" | "truck" | "box" | "x" | "alert";

const icons: Record<IllustrationIcon, LucideIcon> = {
  check: Check,
  clock: Clock,
  truck: Truck,
  box: Package,
  x: X,
  alert: ShieldAlert,
};

const tones: Record<IllustrationTone, { halo: string; ring: string; core: string; dot: string }> = {
  success: { halo: "fill-primary/8", ring: "fill-primary/15", core: "fill-primary", dot: "fill-primary/40" },
  warning: {
    halo: "fill-dot-warning/10",
    ring: "fill-dot-warning/20",
    core: "fill-dot-warning",
    dot: "fill-dot-warning/50",
  },
  danger: {
    halo: "fill-dot-danger/8",
    ring: "fill-dot-danger/15",
    core: "fill-dot-danger",
    dot: "fill-dot-danger/40",
  },
  neutral: {
    halo: "fill-dot-neutral/10",
    ring: "fill-dot-neutral/20",
    core: "fill-dot-neutral",
    dot: "fill-dot-neutral/50",
  },
};

export function StatusIllustration({
  tone,
  icon,
  className,
}: {
  tone: IllustrationTone;
  icon: IllustrationIcon;
  className?: string;
}) {
  const Icon = icons[icon];
  const palette = tones[tone];
  return (
    <div data-status-illustration={`${tone}-${icon}`} className={cn("relative size-32", className)}>
      <svg viewBox="0 0 128 128" aria-hidden="true" className="size-full">
        <circle cx="64" cy="64" r="62" className={palette.halo} />
        <circle cx="64" cy="64" r="46" className={palette.ring} />
        <circle cx="64" cy="64" r="32" className={palette.core} />
        <circle cx="18" cy="34" r="4" className={palette.dot} />
        <circle cx="110" cy="26" r="3" className={palette.dot} />
        <circle cx="112" cy="94" r="5" className={palette.dot} />
        <circle cx="22" cy="100" r="2.5" className={palette.dot} />
      </svg>
      <Icon
        aria-hidden="true"
        strokeWidth={2.5}
        className="absolute left-1/2 top-1/2 size-9 -translate-x-1/2 -translate-y-1/2 text-white"
      />
    </div>
  );
}
