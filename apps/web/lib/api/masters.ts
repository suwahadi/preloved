import "server-only";
import type { InferResponseType } from "hono/client";
import { loadCategories } from "./catalog";
import { unwrap } from "./errors";
import { publicApi } from "./server";

type Client = typeof publicApi;
export type ColorOption = InferResponseType<Client["colors"]["$get"], 200>["data"][number];
export type StyleOption = InferResponseType<Client["styles"]["$get"], 200>["data"][number];
export type SizeOption = InferResponseType<Client["sizes"]["$get"], 200>["data"][number];

const hour = { init: { next: { revalidate: 3600 } } };

export async function loadListingMasters() {
  const [categories, colors, styles, sizes] = await Promise.all([
    loadCategories(),
    unwrap(publicApi.colors.$get({}, hour)).then((body) => body.data),
    unwrap(publicApi.styles.$get({}, hour)).then((body) => body.data),
    unwrap(publicApi.sizes.$get({ query: {} }, hour)).then((body) => body.data),
  ]);
  return { categories, colors, styles, sizes };
}

export type ListingMasters = Awaited<ReturnType<typeof loadListingMasters>>;
