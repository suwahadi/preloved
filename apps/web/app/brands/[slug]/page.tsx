import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { BrandLogo } from "@/components/catalog/brand-logo";
import { Breadcrumbs } from "@/components/catalog/breadcrumbs";
import { ListingView } from "@/components/catalog/listing-view";
import { JsonLd } from "@/components/seo/json-ld";
import { loadBrand, loadFacets, lookupRedirect, searchProductWindow } from "@/lib/api/catalog";
import { getCurrentUser } from "@/lib/api/server";
import { copy } from "@/lib/copy";
import { publicEnv } from "@/lib/env";
import { parseListingQuery } from "@/lib/listing-query";
import { breadcrumbJsonLd, listingRobots } from "@/lib/listing-seo";
import type { SearchParams } from "@/lib/search-params";

type Params = Promise<{ slug: string }>;

async function resolveBrand(slug: string) {
  const brand = await loadBrand(slug);
  if (brand) return brand;
  const target = await lookupRedirect(`/brands/${slug}`);
  if (target) permanentRedirect(target);
  notFound();
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}): Promise<Metadata> {
  const { slug } = await params;
  const brand = await loadBrand(slug);
  if (!brand) return { title: copy.common.notFoundTitle };
  const path = `/brands/${slug}`;
  const title = `${brand.name} Preloved Original`;
  const description = `Belanja produk ${brand.name} preloved original dengan harga terjangkau. Cek kondisi, ukuran, dan lokasi penjual.`;
  return {
    title,
    description,
    openGraph: { title, description, url: path },
    ...listingRobots(path, parseListingQuery(await searchParams)),
  };
}

export default async function BrandPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { slug } = await params;
  const brand = await resolveBrand(slug);
  const path = `/brands/${slug}`;
  const query = parseListingQuery(await searchParams, { brand: slug });
  const [outcome, facets, me] = await Promise.all([
    searchProductWindow(query),
    loadFacets(query),
    getCurrentUser(),
  ]);
  const crumbs = [
    { name: copy.product.breadcrumbHome, path: "/" },
    { name: brand.name, path },
  ];
  return (
    <>
      <JsonLd data={breadcrumbJsonLd(publicEnv.appUrl, crumbs)} />
      <ListingView
        path={path}
        query={query}
        fixed={["brand"]}
        outcome={outcome}
        facets={facets}
        signedIn={Boolean(me)}
        heading={
          <>
            <Breadcrumbs items={crumbs} />
            <div data-brand-header="" className="flex items-center gap-3">
              <BrandLogo
                name={brand.name}
                logoUrl={brand.logo_url}
                className="size-14 border border-border text-lg ring-0 sm:size-16 sm:text-xl"
              />
              <h1 className="min-w-0 text-2xl font-semibold [overflow-wrap:anywhere]">{brand.name}</h1>
            </div>
          </>
        }
      />
    </>
  );
}
