import { Search } from "lucide-react";
import type { Ref } from "react";
import { copy } from "@/lib/copy";

export function SearchBar({
  id,
  className,
  inputRef,
  onSubmit,
}: {
  id: string;
  className?: string;
  inputRef?: Ref<HTMLInputElement>;
  onSubmit?: () => void;
}) {
  return (
    <search className={className}>
      <form action="/search" method="get" onSubmit={onSubmit}>
        <label htmlFor={id} className="sr-only">
          {copy.catalog.searchLabel}
        </label>
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <input
            ref={inputRef}
            id={id}
            type="search"
            name="q"
            maxLength={100}
            enterKeyHint="search"
            autoComplete="off"
            placeholder={copy.catalog.searchPlaceholder}
            className="h-9 w-full rounded-md border border-border bg-muted pl-9 pr-3 text-sm focus:bg-background"
          />
        </div>
        <button type="submit" className="sr-only">
          {copy.catalog.searchSubmit}
        </button>
      </form>
    </search>
  );
}
