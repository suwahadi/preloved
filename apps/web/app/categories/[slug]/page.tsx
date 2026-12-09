import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { Breadcrumbs } from "@/components/catalog/breadcrumbs";
import { ListingView } from "@/components/catalog/listing-view";
import { JsonLd } from "@/components/seo/json-ld";
import {
  findCategory,
  loadCategories,
  loadFacets,
  lookupRedirect,
  searchProductWindow,
} from "@/lib/api/catalog";
import { getCurrentUser } from "@/lib/api/server";
import { copy } from "@/lib/copy";
import { publicEnv } from "@/lib/env";
import { parseListingQuery } from "@/lib/listing-query";
import { breadcrumbJsonLd, listingRobots } from "@/lib/listing-seo";
import type { SearchParams } from "@/lib/search-params";

type Params = Promise<{ slug: string }>;

async function resolveCategory(slug: string) {
  const found = findCategory(await loadCategories(), slug);
  if (found) return found;
  const target = await lookupRedirect(`/categories/${slug}`);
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
  const found = findCategory(await loadCategories(), slug);
  if (!found) return { title: copy.common.notFoundTitle };
  const path = `/categories/${slug}`;
  const query = parseListingQuery(await searchParams);
  const title = found.parent
    ? `${found.node.name} ${found.parent.name} Preloved`
    : `${found.node.name} Preloved`;
  const description = `Jual beli ${found.node.name.toLowerCase()} preloved original dengan harga terjangkau dari penjual di seluruh Indonesia.`;
  return {
    title,
    description,
    openGraph: { title, description, url: path },
    ...listingRobots(path, query),
  };
}

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { slug } = await params;
  const { node, parent } = await resolveCategory(slug);
  const path = `/categories/${slug}`;
  const query = parseListingQuery(await searchParams, { category: slug });
  const [outcome, facets, me] = await Promise.all([
    searchProductWindow(query),
    loadFacets(query),
    getCurrentUser(),
  ]);
  const crumbs = [
    { name: copy.product.breadcrumbHome, path: "/" },
    ...(parent ? [{ name: parent.name, path: `/categories/${parent.slug}` }] : []),
    { name: node.name, path },
  ];
  return (
    <>
      <JsonLd data={breadcrumbJsonLd(publicEnv.appUrl, crumbs)} />
      <ListingView
        path={path}
        query={query}
        fixed={["category"]}
        outcome={outcome}
        facets={facets}
        signedIn={Boolean(me)}
        heading={
          <>
            <Breadcrumbs items={crumbs} />
            <h1 className="text-2xl font-semibold">{node.name}</h1>
          </>
        }
        intro={
          node.children.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {node.children.map((child) => (
                <li key={child.id}>
                  <Link
                    href={`/categories/${child.slug}`}
                    className="inline-block rounded-full border border-border px-3 py-1 text-sm hover:bg-muted"
                  >
                    {child.name}
                  </Link>
                </li>
              ))}
            </ul>
          ) : null
        }
      />
    </>
  );
}
