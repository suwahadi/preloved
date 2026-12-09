import type { Metadata } from "next";
import { currentPage, hasActiveFilters, type ListingQuery } from "./listing-query";

export function listingRobots(
  path: string,
  query: ListingQuery,
  defaultSort = "newest",
): Pick<Metadata, "robots" | "alternates"> {
  const page = currentPage(query);
  const nonDefaultSort = Boolean(query.sort && query.sort !== defaultSort);
  const filtered = hasActiveFilters(query, ["sort", "category", "brand"]) || nonDefaultSort;
  if (filtered) {
    return { robots: { index: false, follow: true }, alternates: { canonical: path } };
  }
  return {
    robots: { index: true, follow: true },
    alternates: { canonical: page > 1 ? `${path}?page=${page}` : path },
  };
}

export function breadcrumbJsonLd(appUrl: string, items: Array<{ name: string; path: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: `${appUrl}${item.path}`,
    })),
  };
}
