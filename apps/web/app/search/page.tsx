import type { Metadata } from "next";
import { ListingView } from "@/components/catalog/listing-view";
import { SearchTracker } from "@/components/catalog/search-tracker";
import { loadFacets, searchProductWindow } from "@/lib/api/catalog";
import { getCurrentUser } from "@/lib/api/server";
import { copy } from "@/lib/copy";
import { parseListingQuery } from "@/lib/listing-query";
import type { SearchParams } from "@/lib/search-params";

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const query = parseListingQuery(await searchParams);
  return {
    title: query.q ? copy.catalog.resultsFor(query.q) : copy.catalog.allProducts,
    robots: { index: false, follow: true },
    alternates: { canonical: "/search" },
  };
}

export default async function SearchPage({ searchParams }: { searchParams: SearchParams }) {
  const query = parseListingQuery(await searchParams);
  const [outcome, facets, me] = await Promise.all([
    searchProductWindow(query),
    loadFacets(query),
    getCurrentUser(),
  ]);
  return (
    <>
      {query.q ? <SearchTracker query={query.q} /> : null}
      <ListingView
        path="/search"
        query={query}
        fixed={[]}
        outcome={outcome}
        facets={facets}
        signedIn={Boolean(me)}
        heading={
          <h1 className="text-2xl font-semibold">
            {query.q ? copy.catalog.resultsFor(query.q) : copy.catalog.allProducts}
          </h1>
        }
      />
    </>
  );
}
