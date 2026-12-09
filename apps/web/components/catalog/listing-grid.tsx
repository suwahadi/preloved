"use client";

import Link from "next/link";
import { useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import type { ProductCard } from "@/lib/api/catalog";
import { copy } from "@/lib/copy";
import { type ListingQuery, listingHref } from "@/lib/listing-query";
import { type AccumulatedPages, accumulatePages, hasMorePages } from "@/lib/listing-window";
import { LoadMore } from "./load-more";
import { ProductGrid } from "./product-card";

type GridState = { source: ProductCard[]; pages: AccumulatedPages<ProductCard> };

export function pageHref(path: string, query: ListingQuery, page: number): string {
  return listingHref(path, query, { page: page > 1 ? String(page) : null });
}

export function ListingGrid({
  path,
  query,
  products,
  page,
  firstPage,
  limit,
  total,
  totalPages,
  signedIn,
  priorityCount = 0,
}: {
  path: string;
  query: ListingQuery;
  products: ProductCard[];
  page: number;
  firstPage: number;
  limit: number;
  total: number;
  totalPages: number;
  signedIn: boolean;
  priorityCount?: number;
}) {
  const resetKey = listingHref(path, query, {});
  const [state, setState] = useState<GridState>(() => ({
    source: products,
    pages: { key: resetKey, firstPage, lastPage: page, items: products },
  }));
  let current = state;
  if (state.source !== products) {
    current = {
      source: products,
      pages: accumulatePages(state.pages, { key: resetKey, firstPage, lastPage: page, items: products }),
    };
    setState(current);
  }
  const { items, firstPage: shownFrom } = current.pages;
  const offset = (shownFrom - 1) * limit;
  return (
    <>
      {shownFrom > 1 ? (
        <Link
          href={pageHref(path, query, shownFrom - 1)}
          className={buttonVariants({ variant: "ghost", size: "sm", className: "mb-4" })}
        >
          {copy.catalog.showPrevious}
        </Link>
      ) : null}
      <ProductGrid products={items} signedIn={signedIn} priorityCount={priorityCount} indexOffset={offset} />
      <LoadMore
        nextHref={hasMorePages(page, totalPages) ? pageHref(path, query, page + 1) : null}
        shown={offset + items.length}
        total={total}
        totalPages={totalPages}
      />
    </>
  );
}
