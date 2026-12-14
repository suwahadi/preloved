import "server-only";
import type { SitemapType } from "@preloved/shared";
import type { InferResponseType } from "hono/client";
import { cookies } from "next/headers";
import { cache } from "react";
import {
  BRANDS_CACHE_TAG,
  CATEGORIES_CACHE_TAG,
  HERO_SLIDES_CACHE_TAG,
  SITE_INFO_CACHE_TAG,
} from "../cache-tags";
import { currentPage, type ListingQuery } from "../listing-query";
import { loadPageWindow, type WindowOutcome } from "../listing-window";
import { isApiError, unwrap } from "./errors";
import { publicApi, sessionApi } from "./server";

type Client = typeof publicApi;
type SearchBody = InferResponseType<Client["search"]["$get"], 200>;
export type ProductCard = SearchBody["data"][number];
export type ListingMeta = SearchBody["meta"];
export type ListingResult = { data: ProductCard[]; meta: ListingMeta };
export type Facets = InferResponseType<Client["filters"]["$get"], 200>["data"];
export type ProductDetail = InferResponseType<Client["products"][":slug"]["$get"], 200>["data"];
export type CategoryNode = InferResponseType<Client["categories"]["$get"], 200>["data"][number];
export type HeroSlide = InferResponseType<Client["hero-slides"]["$get"], 200>["data"][number];
export type SiteInfo = InferResponseType<Client["site"]["$get"], 200>["data"];
export type SellerProfile = InferResponseType<Client["sellers"][":username"]["$get"], 200>["data"];
export type SellerReview = InferResponseType<
  Client["sellers"][":username"]["reviews"]["$get"],
  200
>["data"][number];
export type BrandDetail = InferResponseType<Client["brands"][":slug"]["$get"], 200>["data"];
export type SitemapPage = InferResponseType<Client["seo"]["sitemap"][":type"]["$get"], 200>;

const PUBLIC_REVALIDATE = 60;

async function viewerClient(): Promise<{ client: Client; personalized: boolean }> {
  const store = await cookies();
  if (store.has("sid")) return { client: await sessionApi(), personalized: true };
  return { client: publicApi, personalized: false };
}

function cacheInit(personalized: boolean, seconds = PUBLIC_REVALIDATE) {
  return personalized ? {} : { init: { next: { revalidate: seconds } } };
}

function notFoundOrThrow(error: unknown): null {
  if (isApiError(error) && error.status === 404) return null;
  throw error;
}

export const loadCategories = cache(async (): Promise<CategoryNode[]> => {
  try {
    const body = await unwrap(
      publicApi.categories.$get({}, { init: { next: { revalidate: 3600, tags: [CATEGORIES_CACHE_TAG] } } }),
    );
    return body.data;
  } catch {
    return [];
  }
});

export const loadHeroSlides = cache(async (): Promise<HeroSlide[]> => {
  try {
    const body = await unwrap(
      publicApi["hero-slides"].$get(
        {},
        { init: { next: { revalidate: 3600, tags: [HERO_SLIDES_CACHE_TAG] } } },
      ),
    );
    return body.data;
  } catch {
    return [];
  }
});

export type BrandSummary = InferResponseType<Client["brands"]["$get"], 200>["data"][number];

export const POPULAR_BRANDS_LIMIT = 10;
export const BRAND_DIRECTORY_LIMIT = 100;

export const loadPopularBrands = cache(async (): Promise<BrandSummary[]> => {
  try {
    const body = await unwrap(
      publicApi.brands.$get(
        { query: { sort: "popular", limit: String(POPULAR_BRANDS_LIMIT) } },
        { init: { next: { revalidate: 600, tags: [BRANDS_CACHE_TAG] } } },
      ),
    );
    return body.data;
  } catch {
    return [];
  }
});

export async function loadBrandDirectory(q: string | undefined): Promise<BrandSummary[]> {
  const query: { limit: string; q?: string } = { limit: String(BRAND_DIRECTORY_LIMIT) };
  if (q) query.q = q;
  const body = await unwrap(
    publicApi.brands.$get({ query }, { init: { next: { revalidate: 300, tags: [BRANDS_CACHE_TAG] } } }),
  );
  return body.data;
}

const emptySiteInfo: SiteInfo = { support_whatsapp: null, support_email: null, welcome_image: null };

export const loadSiteInfo = cache(async (): Promise<SiteInfo> => {
  try {
    const body = await unwrap(
      publicApi.site.$get({}, { init: { next: { revalidate: 3600, tags: [SITE_INFO_CACHE_TAG] } } }),
    );
    return body.data;
  } catch {
    return emptySiteInfo;
  }
});

export function findCategory(
  tree: CategoryNode[],
  slug: string,
): { node: CategoryNode; parent: CategoryNode | null } | null {
  for (const parent of tree) {
    if (parent.slug === slug) return { node: parent, parent: null };
    const child = parent.children.find((item) => item.slug === slug);
    if (child) return { node: child, parent };
  }
  return null;
}

function apiQuery(query: ListingQuery, limit?: number): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(query)) {
    if (value) result[key] = value;
  }
  if (limit) result.limit = String(limit);
  return result;
}

export async function searchProducts(
  query: ListingQuery,
  limit?: number,
): Promise<{ result: ListingResult } | { error: string }> {
  const { client, personalized } = await viewerClient();
  try {
    const body = await unwrap(client.search.$get({ query: apiQuery(query, limit) }, cacheInit(personalized)));
    return { result: body };
  } catch (error) {
    if (isApiError(error) && error.status < 500 && error.status !== 0) return { error: error.message };
    throw error;
  }
}

function withPage(query: ListingQuery, page: number): ListingQuery {
  const { page: _page, ...rest } = query;
  return page > 1 ? { ...rest, page: String(page) } : rest;
}

export function searchProductWindow(query: ListingQuery): Promise<WindowOutcome<ProductCard, ListingMeta>> {
  return loadPageWindow(currentPage(query), (page) => searchProducts(withPage(query, page)));
}

export function sellerProductWindow(
  username: string,
  query: ListingQuery,
): Promise<WindowOutcome<ProductCard, ListingMeta>> {
  return loadPageWindow(currentPage(query), (page) => loadSellerProducts(username, withPage(query, page)));
}

export async function loadFacets(query: ListingQuery): Promise<Facets | null> {
  const { sort: _sort, page: _page, ...filters } = query;
  try {
    const body = await unwrap(
      publicApi.filters.$get(
        { query: apiQuery(filters) },
        { init: { next: { revalidate: PUBLIC_REVALIDATE } } },
      ),
    );
    return body.data;
  } catch {
    return null;
  }
}

export const loadProduct = cache(async (slug: string): Promise<ProductDetail | null> => {
  const { client, personalized } = await viewerClient();
  try {
    const body = await unwrap(client.products[":slug"].$get({ param: { slug } }, cacheInit(personalized)));
    return body.data;
  } catch (error) {
    return notFoundOrThrow(error);
  }
});

export async function loadRelated(productId: string): Promise<ProductCard[]> {
  const { client, personalized } = await viewerClient();
  try {
    const body = await unwrap(
      client.products[":id"].related.$get({ param: { id: productId } }, cacheInit(personalized)),
    );
    return body.data;
  } catch {
    return [];
  }
}

export const loadSeller = cache(async (username: string): Promise<SellerProfile | null> => {
  const { client, personalized } = await viewerClient();
  try {
    const body = await unwrap(
      client.sellers[":username"].$get({ param: { username } }, cacheInit(personalized)),
    );
    return body.data;
  } catch (error) {
    return notFoundOrThrow(error);
  }
});

export async function loadSellerProducts(
  username: string,
  query: ListingQuery,
): Promise<{ result: ListingResult } | { error: string }> {
  const { client, personalized } = await viewerClient();
  const params: Record<string, string> = {};
  if (query.sort) params.sort = query.sort;
  if (query.page) params.page = query.page;
  try {
    const body = await unwrap(
      client.sellers[":username"].products.$get(
        { param: { username }, query: params },
        cacheInit(personalized),
      ),
    );
    return { result: body };
  } catch (error) {
    if (isApiError(error) && error.status < 500 && error.status !== 0) return { error: error.message };
    throw error;
  }
}

export async function loadSellerReviews(username: string): Promise<SellerReview[]> {
  try {
    const body = await unwrap(
      publicApi.sellers[":username"].reviews.$get(
        { param: { username }, query: {} },
        { init: { next: { revalidate: PUBLIC_REVALIDATE } } },
      ),
    );
    return body.data;
  } catch {
    return [];
  }
}

export const loadBrand = cache(async (slug: string): Promise<BrandDetail | null> => {
  try {
    const body = await unwrap(
      publicApi.brands[":slug"].$get(
        { param: { slug } },
        { init: { next: { revalidate: 300, tags: [BRANDS_CACHE_TAG] } } },
      ),
    );
    return body.data;
  } catch (error) {
    return notFoundOrThrow(error);
  }
});

export async function lookupRedirect(path: string): Promise<string | null> {
  try {
    const body = await unwrap(
      publicApi.seo.redirect.$get({ query: { path } }, { init: { next: { revalidate: 300 } } }),
    );
    return body.data.to_path;
  } catch {
    return null;
  }
}

export async function loadSitemapPage(type: SitemapType, page: number): Promise<SitemapPage | null> {
  try {
    return await unwrap(
      publicApi.seo.sitemap[":type"].$get(
        { param: { type }, query: { page: String(page) } },
        { init: { next: { revalidate: 3600 } } },
      ),
    );
  } catch {
    return null;
  }
}
