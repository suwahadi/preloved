import { cn } from "@/lib/utils";

export const filterRowClass =
  "-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0";

export function filterPillClass(selected: boolean): string {
  return cn(
    "shrink-0 whitespace-nowrap rounded-full border border-border px-3 py-1 text-sm hover:bg-muted",
    selected && "border-primary bg-primary text-primary-foreground hover:bg-primary",
  );
}
