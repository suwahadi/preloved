import { productStatusLabels } from "@preloved/shared";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DashboardShell } from "@/components/account/account-nav";
import { ListingActions } from "@/components/dashboard/listing-actions";
import { type ListingDraft, ListingForm } from "@/components/dashboard/listing-form";
import { PhotoManager } from "@/components/dashboard/photo-manager";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { FlashToast } from "@/components/ui/flash-toast";
import { StatusBadge } from "@/components/ui/status-badge";
import { loadOwnerProduct } from "@/lib/api/account";
import { loadListingMasters } from "@/lib/api/masters";
import { copy } from "@/lib/copy";
import { firstParam, type SearchParams } from "@/lib/search-params";
import { serverEnv } from "@/lib/server-env";
import { productTone } from "@/lib/status-tones";

export const metadata: Metadata = {
  title: copy.dashboard.editListing,
  robots: { index: false, follow: false },
};

type Params = Promise<{ id: string }>;

export default async function EditListingPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { id } = await params;
  const created = firstParam((await searchParams).created) === "1";
  const [product, masters] = await Promise.all([loadOwnerProduct(id), loadListingMasters()]);
  if (!product?.owner) notFound();
  const owner = product.owner;
  const draft: ListingDraft = {
    title: product.title,
    description: product.description,
    category_id: owner.category_id,
    brand: { id: owner.brand_id, name: product.brand.name },
    gender: product.gender,
    style_ids: owner.style_ids,
    size_id: owner.size_id,
    color_id: owner.color_id,
    condition: product.condition,
    price: String(product.price),
    original_price: product.original_price ? String(product.original_price) : "",
    shipping_cost: String(product.shipping_cost),
    weight_grams: product.weight_grams ? String(product.weight_grams) : "",
    is_negotiable: product.is_negotiable,
    min_offer_price: owner.min_offer_price ? String(owner.min_offer_price) : "",
  };
  const locked = product.status === "reserved" || product.status === "sold";
  return (
    <DashboardShell
      active="/dashboard/products"
      title={copy.dashboard.editListing}
      back="/dashboard/products"
      actions={
        product.status === "active" || locked ? (
          <Link
            href={`/products/${product.slug}`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            {copy.dashboard.view}
          </Link>
        ) : null
      }
    >
      {created ? <FlashToast message={copy.listingForm.saved} param="created" /> : null}
      <Card>
        <CardContent className="flex flex-col gap-3">
          <p className="text-sm">
            {copy.listingForm.statusLabel}:{" "}
            <StatusBadge tone={productTone[product.status]}>
              {productStatusLabels[product.status]}
            </StatusBadge>
          </p>
          {owner.moderation_reason ? (
            <Alert variant="warning">
              {copy.dashboard.moderationReason}: {owner.moderation_reason}
            </Alert>
          ) : null}
          {product.status === "draft" && product.images.length === 0 ? (
            <p className="text-sm text-muted-foreground">{copy.listingForm.publishHint}</p>
          ) : null}
          <ListingActions
            productId={product.id}
            status={product.status}
            redirectAfterDelete="/dashboard/products"
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <h2 className="text-lg font-semibold">{copy.listingForm.photosTitle}</h2>
        </CardHeader>
        <CardContent>
          <PhotoManager
            productId={product.id}
            initialImages={product.images}
            maxImages={serverEnv.productMaxImages}
            disabled={locked}
          />
        </CardContent>
      </Card>
      <ListingForm masters={masters} initial={draft} productId={product.id} locked={locked} />
    </DashboardShell>
  );
}
