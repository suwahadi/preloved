import { searchSorts } from "@preloved/shared";
import Link from "next/link";
import type { ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import type { Facets, ListingResult } from "@/lib/api/catalog";
import { copy } from "@/lib/copy";
import { type ListingKey, type ListingQuery, listingHref } from "@/lib/listing-query";
import { FilterPanel } from "./filter-panel";
import { Pagination } from "./pagination";
import { ProductGrid } from "./product-card";
import { SortSelect } from "./sort-select";

export type ListingOutcome = { result: ListingResult } | { error: string };

export function ListingView({
  path,
  query,
  fixed,
  outcome,
  facets,
  signedIn,
  heading,
  intro,
  showFilters = true,
}: {
  path: string;
  query: ListingQuery;
  fixed: readonly ListingKey[];
  outcome: ListingOutcome;
  facets: Facets | null;
  signedIn: boolean;
  heading: ReactNode;
  intro?: ReactNode;
  showFilters?: boolean;
}) {
  const visibleQuery: ListingQuery = { ...query };
  for (const key of fixed) delete visibleQuery[key];
  const sorts = searchSorts.filter((sort) => sort !== "relevance" || Boolean(query.q));
  const result = "result" in outcome ? outcome.result : null;
  const activeSort = result?.meta.sort ?? query.sort ?? (query.q ? "relevance" : "newest");
  const sortHrefs = Object.fromEntries(
    sorts.map((sort) => [sort, listingHref(path, visibleQuery, { sort })]),
  ) as Record<string, string>;
  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <div className="flex flex-col gap-2">
        {heading}
        {intro}
      </div>
      <div className={showFilters ? "mt-6 grid gap-6 lg:grid-cols-[240px_1fr]" : "mt-6"}>
        {showFilters ? (
          <aside>
            <FilterPanel path={path} query={visibleQuery} facets={facets} fixed={fixed} />
          </aside>
        ) : null}
        <section aria-live="polite">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              {result ? copy.catalog.resultCount(result.meta.total) : null}
            </p>
            <SortSelect value={activeSort} options={sorts} hrefs={sortHrefs} />
          </div>
          {"error" in outcome ? <Alert variant="warning">{outcome.error}</Alert> : null}
          {result && result.data.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-10 text-center">
              <p className="font-medium">{copy.catalog.emptyTitle}</p>
              <p className="mt-1 text-sm text-muted-foreground">{copy.catalog.emptyBody}</p>
              <Link
                href={listingHref(path, query.q && !fixed.includes("q") ? { q: query.q } : {}, {})}
                className={buttonVariants({ variant: "outline", size: "sm", className: "mt-4" })}
              >
                {copy.catalog.clearFilters}
              </Link>
            </div>
          ) : null}
          {result && result.data.length > 0 ? (
            <>
              <ProductGrid products={result.data} signedIn={signedIn} priorityCount={4} />
              <Pagination
                path={path}
                query={visibleQuery}
                page={result.meta.page}
                totalPages={Math.min(result.meta.total_pages, 50)}
              />
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}
