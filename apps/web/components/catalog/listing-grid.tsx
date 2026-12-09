"use client";

import Link from "next/link";
import { LoadMore } from "@/components/pagination/load-more";
import { ProductGridItemsSkeleton } from "@/components/skeletons/catalog";
import { buttonVariants } from "@/components/ui/button";
import type { ProductCard } from "@/lib/api/catalog";
import { copy } from "@/lib/copy";
import { useAccumulatedPages } from "@/lib/hooks/use-accumulated-pages";
import { type ListingQuery, listingHref } from "@/lib/listing-query";
import { hasMorePages } from "@/lib/listing-window";
import { ProductGrid } from "./product-card";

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
  const pages = useAccumulatedPages({ items: products, key: listingHref(path, query, {}), firstPage, page });
  const offset = (pages.firstPage - 1) * limit;
  return (
    <>
      {pages.firstPage > 1 ? (
        <Link
          href={pageHref(path, query, pages.firstPage - 1)}
          className={buttonVariants({ variant: "ghost", size: "sm", className: "mb-4" })}
        >
          {copy.loadMore.products.previous}
        </Link>
      ) : null}
      <ProductGrid
        products={pages.items}
        signedIn={signedIn}
        priorityCount={priorityCount}
        indexOffset={offset}
      />
      <LoadMore
        nextHref={hasMorePages(page, totalPages) ? pageHref(path, query, page + 1) : null}
        shown={offset + pages.items.length}
        total={total}
        totalPages={totalPages}
        noun="products"
        placeholder={<ProductGridItemsSkeleton count={4} />}
      />
    </>
  );
}
