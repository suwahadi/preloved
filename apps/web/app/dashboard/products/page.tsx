import { formatRupiah, productStatuses, productStatusLabels } from "@preloved/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { DashboardShell } from "@/components/account/account-nav";
import { Pagination } from "@/components/catalog/pagination";
import { ListingRowActions } from "@/components/dashboard/listing-actions";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { filterPillClass, filterRowClass } from "@/components/ui/filter-pills";
import { StatusBadge } from "@/components/ui/status-badge";
import { loadOwnerProducts } from "@/lib/api/account";
import { getCurrentUser } from "@/lib/api/server";
import { copy } from "@/lib/copy";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { productTone } from "@/lib/status-tones";

export const metadata: Metadata = {
  title: copy.dashboard.listingsTitle,
  robots: { index: false, follow: false },
};

const tabs = ["", "active", "draft", "pending_review", "reserved", "sold", "archived", "rejected"] as const;

export default async function MyProductsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const rawStatus = firstParam(params.status) ?? "";
  const status = (productStatuses as readonly string[]).includes(rawStatus) ? rawStatus : "";
  const page = Math.max(1, Number(firstParam(params.page) ?? "1") || 1);
  const [products, me] = await Promise.all([loadOwnerProducts(status || null, page), getCurrentUser()]);
  return (
    <DashboardShell
      active="/dashboard/products"
      title={copy.dashboard.listingsTitle}
      actions={
        <Link href="/dashboard/products/new" className={buttonVariants({ size: "sm" })}>
          {copy.dashboard.newListing}
        </Link>
      }
    >
      {me && !me.flags.seller_ready ? (
        <Alert variant="warning">
          {copy.dashboard.sellerNotReady}{" "}
          <Link href="/account/profile" className="font-medium underline">
            {copy.dashboard.completeProfile}
          </Link>
        </Alert>
      ) : null}
      <nav aria-label={copy.listingForm.statusLabel} className={filterRowClass}>
        {tabs.map((tab) => (
          <Link
            key={tab || "all"}
            href={tab ? `/dashboard/products?status=${tab}` : "/dashboard/products"}
            aria-current={status === tab ? "page" : undefined}
            className={filterPillClass(status === tab)}
          >
            {tab ? productStatusLabels[tab] : copy.dashboard.allStatuses}
          </Link>
        ))}
      </nav>
      {products.data.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          {copy.dashboard.emptyListings}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
          {products.data.map((product) => (
            <li key={product.id} className="flex items-center gap-2 p-3">
              <Link
                href={`/dashboard/products/${product.id}/edit`}
                aria-label={`${copy.dashboard.edit} ${product.title}`}
                className="group flex min-w-0 flex-1 items-center gap-3"
              >
                <div className="size-16 shrink-0 overflow-hidden rounded-md bg-muted">
                  {product.thumbnail ? (
                    <img
                      src={product.thumbnail.thumb}
                      alt=""
                      width={64}
                      height={64}
                      loading="lazy"
                      className="size-full object-cover"
                    />
                  ) : null}
                </div>
                <div className="flex min-w-0 flex-col gap-0.5 text-sm">
                  <span className="line-clamp-2 font-medium group-hover:underline">{product.title}</span>
                  <p className="flex flex-wrap items-center gap-2">
                    {formatRupiah(product.price)}
                    <StatusBadge tone={productTone[product.status]}>
                      {productStatusLabels[product.status]}
                    </StatusBadge>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {copy.dashboard.images(product.image_count)} ·{" "}
                    {copy.dashboard.stats(product.view_count, product.favorite_count)}
                  </p>
                  {product.moderation_reason ? (
                    <p className="text-xs text-destructive">
                      {copy.dashboard.moderationReason}: {product.moderation_reason}
                    </p>
                  ) : null}
                </div>
              </Link>
              <ListingRowActions
                productId={product.id}
                status={product.status}
                slug={product.slug}
                title={product.title}
              />
            </li>
          ))}
        </ul>
      )}
      <Pagination
        path="/dashboard/products"
        query={{}}
        extraParams={status ? { status } : {}}
        page={products.meta.page}
        totalPages={products.meta.total_pages}
      />
    </DashboardShell>
  );
}
