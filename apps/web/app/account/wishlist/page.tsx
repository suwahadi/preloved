import type { Metadata } from "next";
import Link from "next/link";
import { AccountShell } from "@/components/account/account-nav";
import { Pagination } from "@/components/catalog/pagination";
import { ProductGrid } from "@/components/catalog/product-card";
import { buttonVariants } from "@/components/ui/button";
import { loadFavorites } from "@/lib/api/account";
import { copy } from "@/lib/copy";
import { currentPage, parseListingQuery } from "@/lib/listing-query";
import type { SearchParams } from "@/lib/search-params";

export const metadata: Metadata = {
  title: copy.wishlist.title,
  robots: { index: false, follow: false },
};

export default async function WishlistPage({ searchParams }: { searchParams: SearchParams }) {
  const query = parseListingQuery(await searchParams);
  const page = currentPage(query);
  const favorites = await loadFavorites(page);
  return (
    <AccountShell active="/account/wishlist" title={copy.wishlist.title} wide>
      {favorites.data.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-10 text-center">
          <p className="text-sm text-muted-foreground">{copy.wishlist.empty}</p>
          <Link href="/search" className={buttonVariants({ size: "sm", className: "mt-4" })}>
            {copy.wishlist.browse}
          </Link>
        </div>
      ) : (
        <>
          <ProductGrid products={favorites.data} signedIn />
          <Pagination
            path="/account/wishlist"
            query={page > 1 ? { page: String(page) } : {}}
            page={favorites.meta.page}
            totalPages={favorites.meta.total_pages}
          />
        </>
      )}
    </AccountShell>
  );
}
