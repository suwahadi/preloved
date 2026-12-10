import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function EmptyNote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        "rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground",
        className,
      )}
    >
      {children}
    </p>
  );
}
