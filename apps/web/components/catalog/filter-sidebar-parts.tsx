"use client";

import { ChevronDown } from "lucide-react";
import { Children, isValidElement, type ReactNode, useId, useState } from "react";
import { copy } from "@/lib/copy";
import { cn } from "@/lib/utils";

export const VISIBLE_OPTIONS = 8;

export function FilterSection({
  title,
  summary,
  defaultOpen,
  children,
}: {
  title: string;
  summary: string | null;
  defaultOpen: boolean;
  children: ReactNode;
}) {
  return (
    <details open={defaultOpen} className="group border-b border-border last:border-b-0">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-muted/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-semibold">{title}</span>
          {summary ? <span className="truncate text-xs text-primary">{summary}</span> : null}
        </span>
        <ChevronDown
          aria-hidden="true"
          className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <div className="px-4 pb-4">{children}</div>
    </details>
  );
}

export function CollapsibleOptions({
  children,
  initiallyExpanded,
  className,
}: {
  children: ReactNode;
  initiallyExpanded: boolean;
  className?: string;
}) {
  const items = Children.toArray(children);
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const listId = useId();
  const collapsible = items.length > VISIBLE_OPTIONS;
  return (
    <div className="flex flex-col gap-2">
      <div id={listId} className={cn("flex flex-col", className)}>
        {items.map((item, index) => (
          <div
            key={isValidElement(item) && item.key !== null ? item.key : index}
            className={cn(!expanded && index >= VISIBLE_OPTIONS && "hidden")}
          >
            {item}
          </div>
        ))}
      </div>
      {collapsible ? (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={listId}
          onClick={() => setExpanded((value) => !value)}
          className="self-start rounded-sm text-sm font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          {expanded ? copy.catalog.showFewerOptions : copy.catalog.showAllOptions}
        </button>
      ) : null}
    </div>
  );
}
