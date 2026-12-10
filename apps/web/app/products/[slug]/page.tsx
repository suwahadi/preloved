import { conditionLabels, formatDateWib, formatRupiah, formatTimeAgo, genderLabels } from "@preloved/shared";
import { ChevronRight, ShoppingBag } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/catalog/breadcrumbs";
import { FavoriteButton } from "@/components/catalog/favorite-button";
import { ProductRow } from "@/components/catalog/product-card";
import { ProductGallery } from "@/components/catalog/product-gallery";
import { ProductViewBeacon } from "@/components/catalog/product-view-beacon";
import { PurchaseProtection } from "@/components/catalog/purchase-protection";
import { RecentlyViewed } from "@/components/catalog/recently-viewed";
import { SellerSummary } from "@/components/catalog/seller-summary";
import { ShareButton } from "@/components/catalog/share-button";
import { StartChatButtons } from "@/components/chat/start-chat-buttons";
import { ReportButton } from "@/components/moderation/report-button";
import { JsonLd } from "@/components/seo/json-ld";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { loadProduct, loadRelated, type ProductDetail } from "@/lib/api/catalog";
import { getCurrentUser } from "@/lib/api/server";
import { copy } from "@/lib/copy";
import { publicEnv } from "@/lib/env";
import { breadcrumbJsonLd } from "@/lib/listing-seo";
import { loginHref } from "@/lib/navigation";

type Params = Promise<{ slug: string }>;

type DetailRow = { label: string; value: string; href?: string; swatch?: string | null };

function productJsonLd(product: ProductDetail) {
  const isNew = product.condition === "new_with_tags" || product.condition === "new_without_tags";
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    description: product.description,
    sku: product.id,
    image: product.images.map((image) => image.large),
    brand: { "@type": "Brand", name: product.brand.name },
    category: product.category.name,
    color: product.color.name,
    offers: {
      "@type": "Offer",
      url: `${publicEnv.appUrl}/products/${product.slug}`,
      price: product.price,
      priceCurrency: "IDR",
      availability: product.status === "sold" ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
      itemCondition: isNew ? "https://schema.org/NewCondition" : "https://schema.org/UsedCondition",
    },
  };
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const product = await loadProduct(slug);
  if (!product) return { title: copy.common.notFoundTitle, robots: { index: false } };
  const description =
    `${formatRupiah(product.price)} · ${conditionLabels[product.condition]} · Ukuran ${product.size.label}. ${product.description}`.slice(
      0,
      160,
    );
  const image = product.images[0];
  const path = `/products/${product.slug}`;
  return {
    title: product.title,
    description,
    alternates: { canonical: path },
    robots: product.indexable ? { index: true, follow: true } : { index: false, follow: true },
    openGraph: {
      title: product.title,
      description,
      url: path,
      type: "website",
      images: image
        ? [{ url: image.large, width: image.width, height: image.height, alt: product.title }]
        : [],
    },
    twitter: { card: image ? "summary_large_image" : "summary", title: product.title, description },
  };
}

export default async function ProductPage({ params }: { params: Params }) {
  const { slug } = await params;
  const [product, me] = await Promise.all([loadProduct(slug), getCurrentUser()]);
  if (!product) notFound();
  const related = await loadRelated(product.id);
  const crumbs = [
    { name: copy.product.breadcrumbHome, path: "/" },
    ...(product.category.parent
      ? [{ name: product.category.parent.name, path: `/categories/${product.category.parent.slug}` }]
      : []),
    { name: product.category.name, path: `/categories/${product.category.slug}` },
    { name: product.title, path: `/products/${product.slug}` },
  ];
  const location = [product.location.city, product.location.province].filter(Boolean).join(", ");
  const facts: DetailRow[] = [
    { label: copy.product.brand, value: product.brand.name, href: `/brands/${product.brand.slug}` },
    {
      label: copy.product.category,
      value: product.category.name,
      href: `/categories/${product.category.slug}`,
    },
    { label: copy.product.size, value: product.size.label, href: `/search?size=${product.size.slug}` },
    {
      label: copy.product.condition,
      value: conditionLabels[product.condition],
      href: `/search?condition=${product.condition}`,
    },
    {
      label: copy.product.color,
      value: product.color.name,
      href: `/search?color=${product.color.slug}`,
      swatch: product.color.hex,
    },
    ...(product.styles.length > 0
      ? [
          {
            label: copy.product.styles,
            value: product.styles.map((style) => style.name).join(", "),
            href: `/search?style=${product.styles.map((style) => style.slug).join(",")}`,
          },
        ]
      : []),
    { label: copy.product.gender, value: genderLabels[product.gender] },
    ...(product.weight_grams
      ? [{ label: copy.product.weight, value: `${product.weight_grams.toLocaleString("id-ID")} gram` }]
      : []),
    ...(location ? [{ label: copy.product.location, value: location }] : []),
    ...(product.published_at
      ? [{ label: copy.product.uploaded, value: formatTimeAgo(product.published_at) }]
      : []),
  ];
  const firstImage = product.images[0];
  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <JsonLd data={productJsonLd(product)} />
      <JsonLd data={breadcrumbJsonLd(publicEnv.appUrl, crumbs)} />
      <ProductViewBeacon
        isOwner={product.is_owner}
        product={{
          id: product.id,
          slug: product.slug,
          title: product.title,
          price: product.price,
          thumb: firstImage?.thumb ?? null,
          width: firstImage?.width ?? null,
          height: firstImage?.height ?? null,
        }}
      />
      <Breadcrumbs items={crumbs} />
      <div className="mt-4 grid gap-8 lg:grid-cols-[minmax(0,560px)_1fr]">
        <ProductGallery images={product.images} title={product.title} />
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <h1 className="text-2xl font-semibold leading-tight">{product.title}</h1>
            <p className="flex items-baseline gap-3">
              <span className="text-2xl font-bold">{formatRupiah(product.price)}</span>
              {product.original_price ? (
                <s className="text-sm text-muted-foreground">{formatRupiah(product.original_price)}</s>
              ) : null}
            </p>
            <p className="text-sm text-muted-foreground">
              {copy.product.shipping}:{" "}
              {product.shipping_cost === 0 ? copy.catalog.freeShipping : formatRupiah(product.shipping_cost)}
              {" · "}
              {product.is_negotiable ? copy.product.negotiable : copy.product.notNegotiable}
            </p>
          </div>
          {product.status === "sold" ? <Alert variant="warning">{copy.product.soldNotice}</Alert> : null}
          {product.status === "reserved" ? <Alert variant="info">{copy.product.reservedNotice}</Alert> : null}
          {product.seller.on_vacation && product.seller.vacation_ends_at ? (
            <Alert variant="info">
              {copy.product.vacationNotice(formatDateWib(product.seller.vacation_ends_at))}
            </Alert>
          ) : null}
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            {product.is_owner ? (
              <>
                <p className="text-sm text-muted-foreground">{copy.product.ownerNotice}</p>
                <Link
                  href={`/dashboard/products/${product.id}/edit`}
                  className={buttonVariants({ size: "sm" })}
                >
                  {copy.product.editListing}
                </Link>
              </>
            ) : product.status === "active" || product.status === "reserved" ? (
              <>
                {product.status === "active" && !product.seller.on_vacation ? (
                  <Link
                    href={
                      me ? `/checkout?product=${product.id}` : loginHref(`/checkout?product=${product.id}`)
                    }
                    className={buttonVariants({ className: "w-full sm:w-auto" })}
                  >
                    <ShoppingBag aria-hidden="true" className="size-4" />
                    {copy.checkout.buyNow}
                  </Link>
                ) : null}
                <StartChatButtons
                  productId={product.id}
                  productSlug={product.slug}
                  signedIn={Boolean(me)}
                  canOffer={
                    product.status === "active" && product.is_negotiable && !product.seller.on_vacation
                  }
                />
              </>
            ) : null}
            <div data-product-quick-actions="" className="flex items-center gap-2 self-end sm:self-auto">
              <FavoriteButton
                productId={product.id}
                initialFavorited={product.is_favorited}
                initialCount={product.favorite_count}
                signedIn={Boolean(me)}
                className="h-10 rounded-md border border-border bg-background px-3 text-sm shadow-none hover:bg-muted"
              />
              <ShareButton
                title={product.title}
                className="size-10 rounded-md border border-border bg-background hover:bg-muted"
              />
            </div>
          </div>
          <section aria-labelledby="details-title" className="flex flex-col gap-4">
            <h2 id="details-title" className="text-base font-semibold">
              {copy.product.details}
            </h2>
            <div className="flex flex-col gap-2">
              <p className="whitespace-pre-line text-sm leading-relaxed">{product.description}</p>
              <p className="text-xs text-muted-foreground">{copy.product.views(product.view_count)}</p>
            </div>
            <dl data-product-facts="" className="divide-y divide-border border-y border-border text-sm">
              {facts.map((fact) => (
                <div key={fact.label} className="relative flex items-center justify-between gap-4 py-3">
                  <dt className="shrink-0 text-muted-foreground">{fact.label}</dt>
                  <dd className="flex min-w-0 items-center justify-end gap-2 text-right font-medium">
                    {fact.swatch ? (
                      <span
                        aria-hidden="true"
                        className="size-3.5 shrink-0 rounded-full border border-border"
                        style={{ backgroundColor: fact.swatch }}
                      />
                    ) : null}
                    {fact.href ? (
                      <Link
                        href={fact.href}
                        className="flex min-w-0 items-center gap-1 after:absolute after:inset-0 hover:underline"
                      >
                        <span className="truncate">{fact.value}</span>
                        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                      </Link>
                    ) : (
                      <span className="truncate">{fact.value}</span>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            <PurchaseProtection />
          </section>
          <SellerSummary seller={product.seller_profile} />
          {me && !product.is_owner ? (
            <ReportButton targetType="product" targetId={product.id} className="self-start" />
          ) : null}
        </div>
      </div>
      {related.length > 0 ? (
        <section aria-labelledby="related-title" className="mt-12">
          <h2 id="related-title" className="mb-4 text-lg font-semibold">
            {copy.product.related}
          </h2>
          <ProductRow products={related} signedIn={Boolean(me)} />
        </section>
      ) : null}
      <RecentlyViewed excludeId={product.id} />
    </div>
  );
}
