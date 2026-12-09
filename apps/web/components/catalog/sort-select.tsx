"use client";

import { useRouter } from "next/navigation";
import { copy } from "@/lib/copy";

export function SortSelect({
  value,
  options,
  hrefs,
}: {
  value: string;
  options: readonly string[];
  hrefs: Record<string, string>;
}) {
  const router = useRouter();
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted-foreground">{copy.catalog.sortLabel}</span>
      <select
        value={value}
        onChange={(event) => {
          const href = hrefs[event.target.value];
          if (href) router.push(href);
        }}
        className="h-9 rounded-md border border-border bg-background px-2 text-sm"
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
