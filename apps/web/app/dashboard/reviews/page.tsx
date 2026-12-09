import { formatDateWib } from "@preloved/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/account/account-nav";
import { Pagination } from "@/components/catalog/pagination";
import { Alert } from "@/components/ui/alert";
import { loadProfile } from "@/lib/api/account";
import { loadSellerReviews } from "@/lib/api/finance";
import { copy } from "@/lib/copy";
import { pageParam } from "@/lib/search-params";

export const metadata: Metadata = {
  title: copy.reviews.received,
  robots: { index: false, follow: false },
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function DashboardReviewsPage({ searchParams }: { searchParams: SearchParams }) {
  const profile = await loadProfile();
  if (!profile) redirect("/login?next=/dashboard/reviews");
  const page = pageParam((await searchParams).page);
  const result = profile.username ? await loadSellerReviews(profile.username, page) : null;
  return (
    <DashboardShell active="/dashboard/reviews" title={copy.reviews.received}>
      {!result ? (
        <Alert variant="info">
          {copy.reviews.needUsername}{" "}
          <Link href="/account/profile" className="font-medium underline">
            {copy.nav.profile}
          </Link>
        </Alert>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            {result.profile.rating_average !== null
              ? copy.reviews.average(result.profile.rating_average.toFixed(1), result.profile.rating_count)
              : copy.reviews.empty}
          </p>
          {result.reviews.data.length === 0 ? null : (
            <ul className="flex flex-col gap-3">
              {result.reviews.data.map((review) => (
                <li key={review.id} className="rounded-lg border border-border p-4 text-sm">
                  <p className="font-medium">
                    <span className="text-warning-foreground" aria-hidden="true">
                      {"★".repeat(review.rating)}
                    </span>
                    <span className="sr-only">{copy.reviews.star(review.rating)}</span>
                    <span className="ml-2 font-normal text-muted-foreground">
                      {copy.reviews.from(review.reviewer_name)} · {formatDateWib(review.created_at)}
                    </span>
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{review.product_title}</p>
                  {review.comment ? <p className="mt-2 whitespace-pre-line">{review.comment}</p> : null}
                </li>
              ))}
            </ul>
          )}
          <Pagination
            path="/dashboard/reviews"
            query={{}}
            page={page}
            totalPages={result.reviews.meta.total_pages}
          />
        </div>
      )}
    </DashboardShell>
  );
}
