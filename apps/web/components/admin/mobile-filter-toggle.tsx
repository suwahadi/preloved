"use client";

import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { adminCopy } from "@/lib/copy/admin";
import { cn } from "@/lib/utils";

export function MobileFilterToggle({ activeCount, children }: { activeCount: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div className="flex flex-col gap-3">
      <Button
        type="button"
        variant="outline"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="justify-between self-stretch sm:hidden"
      >
        <span className="flex items-center gap-2">
          <SlidersHorizontal aria-hidden="true" className="size-4" />
          {activeCount > 0 ? adminCopy.common.filterCount(activeCount) : adminCopy.common.filter}
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn("size-4 transition-transform motion-reduce:transition-none", open && "rotate-180")}
        />
      </Button>
      <div id={panelId} data-filter-panel="" className={cn(!open && "max-sm:hidden")}>
        {children}
      </div>
    </div>
  );
}
