import type { Metadata } from "next";
import Link from "next/link";
import { AccountShell } from "@/components/account/account-nav";
import { ListingGrid } from "@/components/catalog/listing-grid";
import { ListingNavigationProvider } from "@/components/catalog/listing-navigation";
import { buttonVariants } from "@/components/ui/button";
import { loadFavorites } from "@/lib/api/account";
import { copy } from "@/lib/copy";
import { currentPage, parseListingQuery } from "@/lib/listing-query";
import { loadPageWindow } from "@/lib/listing-window";
import type { SearchParams } from "@/lib/search-params";

export const metadata: Metadata = {
  title: copy.wishlist.title,
  robots: { index: false, follow: false },
};

export default async function WishlistPage({ searchParams }: { searchParams: SearchParams }) {
  const query = parseListingQuery(await searchParams);
  const outcome = await loadPageWindow(currentPage(query), async (page) => ({
    result: await loadFavorites(page),
  }));
  if ("error" in outcome) throw new Error(outcome.error);
  const { result, firstPage } = outcome;
  return (
    <AccountShell active="/account/wishlist" title={copy.wishlist.title} wide>
      {result.data.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-10 text-center">
          <p className="text-sm text-muted-foreground">{copy.wishlist.empty}</p>
          <Link href="/search" className={buttonVariants({ size: "sm", className: "mt-4" })}>
            {copy.wishlist.browse}
          </Link>
        </div>
      ) : (
        <ListingNavigationProvider>
          <ListingGrid
            path="/account/wishlist"
            query={{}}
            products={result.data}
            page={result.meta.page}
            firstPage={firstPage}
            limit={result.meta.limit}
            total={result.meta.total}
            totalPages={result.meta.total_pages}
            signedIn
          />
        </ListingNavigationProvider>
      )}
    </AccountShell>
  );
}
