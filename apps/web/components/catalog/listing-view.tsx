import { searchSorts } from "@preloved/shared";
import type { ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import type { Facets, ListingResult } from "@/lib/api/catalog";
import { copy } from "@/lib/copy";
import { type ListingKey, type ListingQuery, listingHref } from "@/lib/listing-query";
import { FilterPanel } from "./filter-panel";
import { ListingGrid } from "./listing-grid";
import { ListingLink, ListingNavigationProvider, ListingResultsFrame } from "./listing-navigation";
import { SortSelect } from "./sort-select";

export type ListingOutcome = { result: ListingResult; firstPage: number } | { error: string };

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
  inlineHeading = false,
  discover,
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
  inlineHeading?: boolean;
  discover?: ReactNode;
}) {
  const visibleQuery: ListingQuery = { ...query };
  for (const key of fixed) delete visibleQuery[key];
  const sorts = searchSorts.filter((sort) => sort !== "relevance" || Boolean(query.q));
  const result = "result" in outcome ? outcome.result : null;
  const firstPage = "result" in outcome ? outcome.firstPage : 1;
  const activeSort = result?.meta.sort ?? query.sort ?? (query.q ? "relevance" : "newest");
  const sortHrefs = Object.fromEntries(
    sorts.map((sort) => [sort, listingHref(path, visibleQuery, { sort })]),
  ) as Record<string, string>;
  const filterProps = {
    path,
    query: visibleQuery,
    facets,
    fixed,
    sorts,
    defaultSort: query.q ? "relevance" : "newest",
  };
  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      {inlineHeading ? null : (
        <div className="mb-6 flex flex-col gap-2">
          {heading}
          {intro}
        </div>
      )}
      <ListingNavigationProvider>
        <div
          className={
            showFilters
              ? "grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[272px_minmax(0,1fr)] lg:gap-8"
              : undefined
          }
        >
          {showFilters ? (
            <aside className="hidden lg:block">
              <FilterPanel {...filterProps} variant="sidebar" />
            </aside>
          ) : null}
          <section aria-label={copy.catalog.resultsLabel}>
            {inlineHeading ? (
              <div data-listing-toolbar="" className="mb-4 flex items-center justify-between gap-3">
                <div className="min-w-0">{heading}</div>
                <div className="shrink-0">
                  <SortSelect value={activeSort} options={sorts} hrefs={sortHrefs} hideLabel />
                </div>
              </div>
            ) : (
              <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
                {showFilters ? <FilterPanel {...filterProps} variant="overlay" /> : null}
                <p role="status" className="text-sm text-muted-foreground max-sm:order-last max-sm:w-full">
                  {result ? copy.catalog.resultCount(result.meta.total) : null}
                </p>
                <div className="ml-auto">
                  <SortSelect value={activeSort} options={sorts} hrefs={sortHrefs} />
                </div>
              </div>
            )}
            {discover ? (
              <div data-search-discovery="" className="mb-8 flex flex-col gap-8">
                {discover}
              </div>
            ) : null}
            <ListingResultsFrame>
              {"error" in outcome ? <Alert variant="warning">{outcome.error}</Alert> : null}
              {result && result.data.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-10 text-center">
                  <p className="font-medium">{copy.catalog.emptyTitle}</p>
                  <p className="mt-1 text-sm text-muted-foreground">{copy.catalog.emptyBody}</p>
                  <ListingLink
                    href={listingHref(path, query.q && !fixed.includes("q") ? { q: query.q } : {}, {})}
                    className={buttonVariants({ variant: "outline", size: "sm", className: "mt-4" })}
                  >
                    {copy.catalog.clearFilters}
                  </ListingLink>
                </div>
              ) : null}
              {result && result.data.length > 0 ? (
                <ListingGrid
                  path={path}
                  query={visibleQuery}
                  products={result.data}
                  page={result.meta.page}
                  firstPage={firstPage}
                  limit={result.meta.limit}
                  total={result.meta.total}
                  totalPages={result.meta.total_pages}
                  signedIn={signedIn}
                  priorityCount={4}
                />
              ) : null}
            </ListingResultsFrame>
          </section>
        </div>
      </ListingNavigationProvider>
    </div>
  );
}
