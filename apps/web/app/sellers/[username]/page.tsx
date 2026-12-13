import { formatDateWib } from "@preloved/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Avatar } from "@/components/catalog/avatar";
import { FollowButton } from "@/components/catalog/follow-button";
import { ListingView } from "@/components/catalog/listing-view";
import { BlockButton } from "@/components/moderation/block-button";
import { ReportButton } from "@/components/moderation/report-button";
import { buttonVariants } from "@/components/ui/button";
import { StarRating } from "@/components/ui/star-rating";
import { StatusBadge } from "@/components/ui/status-badge";
import { loadSeller, loadSellerReviews, lookupRedirect, sellerProductWindow } from "@/lib/api/catalog";
import { loadBlockedUsers } from "@/lib/api/chat";
import { getCurrentUser } from "@/lib/api/server";
import { copy } from "@/lib/copy";
import { parseListingQuery } from "@/lib/listing-query";
import { listingRobots } from "@/lib/listing-seo";
import type { SearchParams } from "@/lib/search-params";

type Params = Promise<{ username: string }>;

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}): Promise<Metadata> {
  const { username } = await params;
  const seller = await loadSeller(username);
  if (!seller) return { title: copy.common.notFoundTitle, robots: { index: false } };
  const path = `/sellers/${seller.username}`;
  const title = `${seller.name} (@${seller.username})`;
  const description =
    seller.bio?.slice(0, 160) ?? `Lihat ${seller.active_listing_count} listing preloved dari ${seller.name}.`;
  const query = parseListingQuery(await searchParams);
  const seo = listingRobots(path, { sort: query.sort, page: query.page });
  return {
    title,
    description,
    openGraph: { title, description, url: path, type: "profile" },
    ...seo,
    robots: seller.active_listing_count > 0 ? seo.robots : { index: false, follow: true },
  };
}

export default async function SellerPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { username } = await params;
  const seller = await loadSeller(username);
  if (!seller) {
    const target = await lookupRedirect(`/sellers/${username}`);
    if (target) permanentRedirect(target);
    notFound();
  }
  const path = `/sellers/${seller.username}`;
  const raw = parseListingQuery(await searchParams);
  const query = { ...(raw.sort ? { sort: raw.sort } : {}), ...(raw.page ? { page: raw.page } : {}) };
  const [outcome, reviews, me] = await Promise.all([
    sellerProductWindow(seller.username, query),
    loadSellerReviews(seller.username),
    getCurrentUser(),
  ]);
  const blockedIds = new Set(
    me && !seller.is_self ? (await loadBlockedUsers()).map((blocked) => blocked.id) : [],
  );
  return (
    <>
      <section className="mx-auto max-w-6xl px-4 pt-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <Avatar name={seller.name} url={seller.avatar_url} size={72} />
          <div className="flex-1">
            <h1 className="text-2xl font-semibold">{seller.name}</h1>
            <p className="text-sm text-muted-foreground">
              @{seller.username} · {copy.product.joined(formatDateWib(seller.joined_at))}
            </p>
            {seller.bio ? <p className="mt-2 max-w-2xl whitespace-pre-line text-sm">{seller.bio}</p> : null}
            <p data-seller-meta="" className="mt-2 text-sm text-muted-foreground">
              {[copy.product.followers(seller.follower_count), seller.city].filter(Boolean).join(" · ")}
            </p>
            {seller.on_vacation && seller.vacation_ends_at ? (
              <StatusBadge tone="warning" className="mt-2 whitespace-normal">
                {copy.seller.onVacation(formatDateWib(seller.vacation_ends_at))}
              </StatusBadge>
            ) : null}
          </div>
          {seller.is_self ? (
            <Link
              href="/account/profile"
              className={buttonVariants({ variant: "outline", size: "sm", className: "w-full sm:w-auto" })}
            >
              {copy.seller.editProfile}
            </Link>
          ) : (
            <div className="flex items-center gap-2">
              <FollowButton
                username={seller.username}
                initialFollowing={seller.is_following}
                signedIn={Boolean(me)}
              />
              {me ? (
                <>
                  <BlockButton userId={seller.id} initialBlocked={blockedIds.has(seller.id)} size="sm" />
                  <ReportButton
                    targetType="user"
                    targetId={seller.id}
                    compact
                    className="size-10 justify-center rounded-md hover:bg-muted sm:size-8"
                  />
                </>
              ) : null}
            </div>
          )}
        </div>
        <dl className="mt-6 grid grid-cols-3 divide-x divide-border rounded-lg border border-border py-4 text-center text-sm">
          <div>
            <dt className="text-muted-foreground">{copy.seller.listings}</dt>
            <dd className="text-lg font-semibold">{seller.active_listing_count}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{copy.seller.sold}</dt>
            <dd className="text-lg font-semibold">{seller.sold_count}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{copy.seller.reviews}</dt>
            {seller.rating_average !== null && seller.rating_count > 0 ? (
              <dd className="text-lg font-semibold">
                {seller.rating_average.toFixed(1)}
                <span className="text-xs font-normal text-muted-foreground"> ({seller.rating_count})</span>
              </dd>
            ) : (
              <dd className="flex h-7 items-center justify-center text-sm text-muted-foreground">
                {copy.seller.noRatingYet}
              </dd>
            )}
          </div>
        </dl>
      </section>
      <ListingView
        path={path}
        query={query}
        fixed={[]}
        outcome={outcome}
        facets={null}
        signedIn={Boolean(me)}
        showFilters={false}
        inlineHeading
        heading={
          <h2 className="truncate text-lg font-semibold">
            {copy.seller.listingsHeading(seller.active_listing_count)}
          </h2>
        }
      />
      <section aria-labelledby="reviews-title" className="mx-auto max-w-6xl px-4 pb-10">
        <h2 id="reviews-title" className="text-lg font-semibold">
          {copy.seller.reviews}
        </h2>
        {reviews.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">{copy.seller.noReviews}</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {reviews.map((review) => (
              <li key={review.id} className="rounded-lg border border-border p-4 text-sm">
                <p className="flex flex-wrap items-center gap-x-2 font-medium">
                  <StarRating rating={review.rating} />
                  <span className="font-normal text-muted-foreground">
                    {review.reviewer_name} · {formatDateWib(review.created_at)}
                  </span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{review.product_title}</p>
                {review.comment ? <p className="mt-2 whitespace-pre-line">{review.comment}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
