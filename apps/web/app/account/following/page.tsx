import type { Metadata } from "next";
import Link from "next/link";
import { AccountShell } from "@/components/account/account-nav";
import { Avatar } from "@/components/catalog/avatar";
import { ProductGrid } from "@/components/catalog/product-card";
import { buttonVariants } from "@/components/ui/button";
import { EmptyNote } from "@/components/ui/empty-note";
import { loadFeed, loadFollowing } from "@/lib/api/account";
import { copy } from "@/lib/copy";
import { firstParam, type SearchParams } from "@/lib/search-params";

export const metadata: Metadata = {
  title: copy.following.title,
  robots: { index: false, follow: false },
};

export default async function FollowingPage({ searchParams }: { searchParams: SearchParams }) {
  const cursor = firstParam((await searchParams).cursor);
  const [following, feed] = await Promise.all([loadFollowing(), loadFeed(cursor)]);
  return (
    <AccountShell active="/account/following" title={copy.following.title}>
      <section aria-labelledby="following-sellers">
        <h2 id="following-sellers" className="text-lg font-semibold">
          {copy.following.sellersTitle}
        </h2>
        {following.data.length === 0 ? (
          <EmptyNote className="mt-3">{copy.following.emptySellers}</EmptyNote>
        ) : (
          <ul className="mt-3 flex gap-4 overflow-x-auto pb-2">
            {following.data.map((seller) => (
              <li key={seller.id} className="w-24 shrink-0 text-center">
                <Link
                  href={seller.username ? `/sellers/${seller.username}` : "#"}
                  className="flex flex-col items-center gap-1 text-xs"
                >
                  <Avatar name={seller.name} url={seller.avatar_url} size={56} />
                  <span className="line-clamp-1 font-medium">{seller.name}</span>
                  <span className="text-muted-foreground">
                    {seller.active_listing_count} {copy.seller.listings.toLowerCase()}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      {following.data.length === 0 ? null : <FeedSection feed={feed} />}
    </AccountShell>
  );
}

function FeedSection({ feed }: { feed: Awaited<ReturnType<typeof loadFeed>> }) {
  return (
    <section aria-labelledby="following-feed">
      <h2 id="following-feed" className="mb-3 text-lg font-semibold">
        {copy.following.feedTitle}
      </h2>
      {feed.data.length === 0 ? (
        <EmptyNote>{copy.following.emptyFeed}</EmptyNote>
      ) : (
        <ProductGrid products={feed.data} signedIn />
      )}
      {feed.meta.next_cursor ? (
        <Link
          href={`/account/following?cursor=${encodeURIComponent(feed.meta.next_cursor)}`}
          className={buttonVariants({ variant: "outline", className: "mt-6 w-full sm:w-auto" })}
        >
          {copy.following.loadMore}
        </Link>
      ) : null}
    </section>
  );
}
