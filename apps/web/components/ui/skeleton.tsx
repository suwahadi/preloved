import type { ReactNode } from "react";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-md bg-muted motion-reduce:animate-none", className)}
    />
  );
}

export function SkeletonRegion({
  children,
  className,
  label = copy.common.loading,
}: {
  children: ReactNode;
  className?: string;
  label?: string;
}) {
  return (
    <div role="status" aria-busy="true" data-skeleton="" className={cn("animate-skeleton-in", className)}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

export function placeholderKeys(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `skeleton-${index}`);
}
