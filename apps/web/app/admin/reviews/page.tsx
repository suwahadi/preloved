import { formatShortDateTimeWib, reviewStatuses, reviewStatusLabels } from "@preloved/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { AdminAction } from "@/components/admin/admin-action";
import { AdminFilters } from "@/components/admin/admin-filters";
import {
  AdminPagination,
  AdminShell,
  Cell,
  DataTable,
  EmptyState,
  StatusPill,
} from "@/components/admin/admin-shell";
import { StarRating } from "@/components/ui/star-rating";
import { adminQuery, type SearchParams } from "@/lib/admin-query";
import { loadAdminReviews } from "@/lib/api/admin";
import { adminCopy } from "@/lib/copy/admin";
import { reviewTone } from "@/lib/status-tones";

export const metadata: Metadata = { title: adminCopy.nav.reviews };

export default async function AdminReviewsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const { query, page, values, extra } = adminQuery(await searchParams, {
    status: reviewStatuses,
    reported: ["true"],
  });
  const result = await loadAdminReviews(query);
  const copy = adminCopy.reviews;
  return (
    <AdminShell active="/admin/reviews" title={adminCopy.nav.reviews}>
      <AdminFilters
        path="/admin/reviews"
        selects={[
          {
            name: "status",
            label: adminCopy.common.status,
            value: values.status ?? "",
            options: [
              { value: "", label: adminCopy.common.all },
              ...reviewStatuses.map((status) => ({ value: status, label: reviewStatusLabels[status] })),
            ],
          },
          {
            name: "reported",
            label: adminCopy.common.reportFilter,
            value: values.reported ?? "",
            options: [
              { value: "", label: adminCopy.common.all },
              { value: "true", label: copy.reported },
            ],
          },
        ]}
      />
      {result.data.length === 0 ? (
        <EmptyState>{adminCopy.common.empty}</EmptyState>
      ) : (
        <DataTable head={[adminCopy.nav.reviews, adminCopy.orders.order, adminCopy.common.actions]}>
          {result.data.map((review) => (
            <tr key={review.id}>
              <Cell className="max-w-md">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <StarRating rating={review.rating} />
                  <StatusPill tone={reviewTone[review.status]}>
                    {reviewStatusLabels[review.status]}
                  </StatusPill>
                  {review.report_count > 0 ? (
                    <StatusPill tone="warning">{copy.reportCount(review.report_count)}</StatusPill>
                  ) : null}
                </span>
                {review.comment ? <p className="whitespace-pre-line">{review.comment}</p> : null}
                <span className="block text-xs text-muted-foreground">
                  {review.reviewer.name} → {review.seller.name} · {formatShortDateTimeWib(review.created_at)}
                </span>
                {review.hidden_reason ? (
                  <span className="block text-xs text-muted-foreground">
                    {copy.hiddenReason}: {review.hidden_reason}
                  </span>
                ) : null}
              </Cell>
              <Cell>
                <Link
                  href={`/admin/orders/${review.order_number}`}
                  className="whitespace-nowrap font-mono hover:underline"
                >
                  {review.order_number}
                </Link>
                <span className="block text-xs text-muted-foreground">{review.product_title}</span>
              </Cell>
              <Cell>
                {review.status === "visible" ? (
                  <AdminAction kind="review.hide" id={review.id} label={copy.hide} variant="destructive" />
                ) : (
                  <AdminAction kind="review.unhide" id={review.id} label={copy.unhide} />
                )}
              </Cell>
            </tr>
          ))}
        </DataTable>
      )}
      <AdminPagination path="/admin/reviews" page={page} totalPages={result.meta.total_pages} extra={extra} />
    </AdminShell>
  );
}
