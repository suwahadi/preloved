"use client";

import { SlidersHorizontal } from "lucide-react";
import { createContext, type ReactNode, useContext, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";

const FilterDrawerContext = createContext<() => void>(() => {});

export function useCloseFilterDrawer(): () => void {
  return useContext(FilterDrawerContext);
}

export function FilterDrawer({ children, activeCount }: { children: ReactNode; activeCount: number }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div>
      <Button
        variant="outline"
        size="sm"
        className="lg:hidden"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <SlidersHorizontal aria-hidden="true" className="size-4" />
        {copy.catalog.filters}
        {activeCount > 0 ? ` (${activeCount})` : ""}
      </Button>
      <div id={panelId} className={cn("mt-4 lg:mt-0 lg:block", open ? "block" : "hidden")}>
        <FilterDrawerContext.Provider value={() => setOpen(false)}>{children}</FilterDrawerContext.Provider>
      </div>
    </div>
  );
}
