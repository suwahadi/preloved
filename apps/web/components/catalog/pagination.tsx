import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { copy } from "@/lib/copy";
import { type ListingQuery, listingHref } from "@/lib/listing-query";
import { cn } from "@/lib/utils";

export function Pagination({
  path,
  query,
  page,
  totalPages,
  extraParams = {},
}: {
  path: string;
  query: ListingQuery;
  page: number;
  totalPages: number;
  extraParams?: Record<string, string>;
}) {
  if (totalPages <= 1) return null;
  const pageHref = (target: number) => {
    const href = listingHref(path, query, { page: target > 1 ? String(target) : null });
    const extra = new URLSearchParams(extraParams).toString();
    if (!extra) return href;
    return `${href}${href.includes("?") ? "&" : "?"}${extra}`;
  };
  const disabled = "pointer-events-none opacity-50";
  return (
    <nav aria-label={copy.catalog.paginationLabel} className="mt-8 flex items-center justify-between gap-4">
      <Link
        href={pageHref(page - 1)}
        aria-disabled={page <= 1}
        tabIndex={page <= 1 ? -1 : undefined}
        rel="prev"
        className={cn(buttonVariants({ variant: "outline", size: "sm" }), page <= 1 && disabled)}
      >
        {copy.catalog.previous}
      </Link>
      <p className="text-sm text-muted-foreground">{copy.catalog.pageOf(page, totalPages)}</p>
      <Link
        href={pageHref(page + 1)}
        aria-disabled={page >= totalPages}
        tabIndex={page >= totalPages ? -1 : undefined}
        rel="next"
        className={cn(buttonVariants({ variant: "outline", size: "sm" }), page >= totalPages && disabled)}
      >
        {copy.catalog.next}
      </Link>
    </nav>
  );
}
