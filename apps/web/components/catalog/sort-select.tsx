"use client";

import { useState } from "react";
import { copy } from "@/lib/copy";
import { useListingNavigation } from "./listing-navigation";

export function SortSelect({
  value,
  options,
  hrefs,
  hideLabel = false,
}: {
  value: string;
  options: readonly string[];
  hrefs: Record<string, string>;
  hideLabel?: boolean;
}) {
  const { navigate } = useListingNavigation();
  const [selected, setSelected] = useState({ source: value, current: value });
  if (selected.source !== value) setSelected({ source: value, current: value });
  const current = selected.source === value ? selected.current : value;
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className={hideLabel ? "sr-only" : "text-muted-foreground"}>{copy.catalog.sortLabel}</span>
      <select
        value={current}
        onChange={(event) => {
          const next = event.target.value;
          const href = hrefs[next];
          if (!href) return;
          setSelected({ source: value, current: next });
          navigate(href, { scroll: false });
        }}
        className="h-10 rounded-md border border-input bg-background px-2 text-sm sm:h-9"
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {copy.catalog.sorts[option] ?? option}
          </option>
        ))}
      </select>
    </label>
  );
}
