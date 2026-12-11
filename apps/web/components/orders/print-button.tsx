"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";

export function PrintButton({
  variant = "outline",
  compact,
  className,
}: {
  variant?: "default" | "outline";
  compact?: boolean;
  className?: string;
}) {
  return (
    <Button
      variant={variant}
      size="lg"
      className={cn(compact && "px-3", className)}
      onClick={() => window.print()}
    >
      <Printer aria-hidden="true" className={cn("size-4 shrink-0", compact && "max-sm:hidden")} />
      {copy.orders.print}
    </Button>
  );
}
