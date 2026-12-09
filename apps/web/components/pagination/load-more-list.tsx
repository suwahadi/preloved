"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ListingNavigationProvider } from "@/components/catalog/listing-navigation";
import { buttonVariants } from "@/components/ui/button";
import { copy } from "@/lib/copy";
import { useAccumulatedPages } from "@/lib/hooks/use-accumulated-pages";
import { hasMorePages, pagedHref } from "@/lib/listing-window";
import { cn } from "@/lib/utils";
import { LoadMore, type LoadMoreNoun } from "./load-more";

export type LoadMoreItem = { id: string; node: ReactNode };

export type LoadMoreMeta = { page: number; limit: number; total: number; total_pages: number };

function ListItems({
  path,
  params,
  items,
  meta,
  firstPage,
  noun,
  className,
  placeholder,
}: {
  path: string;
  params: Record<string, string>;
  items: LoadMoreItem[];
  meta: LoadMoreMeta;
  firstPage: number;
  noun: LoadMoreNoun;
  className?: string;
  placeholder: ReactNode;
}) {
  const pages = useAccumulatedPages({
    items,
    key: pagedHref(path, params, 1),
    firstPage,
    page: meta.page,
  });
  const offset = (pages.firstPage - 1) * meta.limit;
  return (
    <>
      {pages.firstPage > 1 ? (
        <Link
          href={pagedHref(path, params, pages.firstPage - 1)}
          className={buttonVariants({ variant: "ghost", size: "sm", className: "mb-4 self-start" })}
        >
          {copy.loadMore[noun].previous}
        </Link>
      ) : null}
      <ul className={cn("divide-y divide-border rounded-lg border border-border", className)}>
        {pages.items.map((item, index) => (
          <li key={item.id} data-list-index={offset + index} className="animate-content-in">
            {item.node}
          </li>
        ))}
      </ul>
      <LoadMore
        nextHref={hasMorePages(meta.page, meta.total_pages) ? pagedHref(path, params, meta.page + 1) : null}
        shown={offset + pages.items.length}
        total={meta.total}
        totalPages={meta.total_pages}
        noun={noun}
        placeholder={placeholder}
      />
    </>
  );
}

export function LoadMoreList(props: Parameters<typeof ListItems>[0]) {
  return (
    <ListingNavigationProvider>
      <ListItems {...props} />
    </ListingNavigationProvider>
  );
}
