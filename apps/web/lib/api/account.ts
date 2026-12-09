import "server-only";
import type { InferResponseType } from "hono/client";
import { isApiError, unwrap } from "./errors";
import { publicApi, sessionApi } from "./server";

type Client = Awaited<ReturnType<typeof sessionApi>>;
export type Profile = InferResponseType<Client["users"]["me"]["$get"], 200>["data"];
export type SessionItem = InferResponseType<Client["users"]["me"]["sessions"]["$get"], 200>["data"][number];
export type Address = InferResponseType<Client["users"]["me"]["addresses"]["$get"], 200>["data"][number];
export type Province = InferResponseType<Client["locations"]["provinces"]["$get"], 200>["data"][number];
export type FavoritesPage = InferResponseType<Client["users"]["me"]["favorites"]["$get"], 200>;
export type FollowingPage = InferResponseType<Client["users"]["me"]["following"]["$get"], 200>;
export type FeedPage = InferResponseType<Client["users"]["me"]["feed"]["$get"], 200>;
export type OwnerProductsPage = InferResponseType<Client["users"]["me"]["products"]["$get"], 200>;
export type OwnerProductDetail = InferResponseType<
  Client["users"]["me"]["products"][":id"]["$get"],
  200
>["data"];

export async function loadProfile(): Promise<Profile | null> {
  try {
    const client = await sessionApi();
    return (await unwrap(client.users.me.$get())).data;
  } catch {
    return null;
  }
}

export async function loadSessions(): Promise<SessionItem[]> {
  try {
    const client = await sessionApi();
    return (await unwrap(client.users.me.sessions.$get())).data;
  } catch {
    return [];
  }
}

export async function loadAddresses(): Promise<Address[]> {
  const client = await sessionApi();
  return (await unwrap(client.users.me.addresses.$get())).data;
}

export async function loadProvinces(): Promise<Province[]> {
  try {
    return (await unwrap(publicApi.locations.provinces.$get({}, { init: { next: { revalidate: 86400 } } })))
      .data;
  } catch {
    return [];
  }
}

export async function loadFavorites(page: number): Promise<FavoritesPage> {
  const client = await sessionApi();
  return unwrap(client.users.me.favorites.$get({ query: { page: String(page) } }));
}

export async function loadFollowing(): Promise<FollowingPage> {
  const client = await sessionApi();
  return unwrap(client.users.me.following.$get({ query: {} }));
}

export async function loadFeed(cursor: string | null): Promise<FeedPage> {
  const client = await sessionApi();
  return unwrap(client.users.me.feed.$get({ query: cursor ? { cursor } : {} }));
}

export async function loadOwnerProducts(status: string | null, page: number): Promise<OwnerProductsPage> {
  const client = await sessionApi();
  const query: Record<string, string> = { page: String(page) };
  if (status) query.status = status;
  return unwrap(client.users.me.products.$get({ query }));
}

export async function loadOwnerProduct(id: string): Promise<OwnerProductDetail | null> {
  try {
    const client = await sessionApi();
    return (await unwrap(client.users.me.products[":id"].$get({ param: { id } }))).data;
  } catch (error) {
    if (isApiError(error) && (error.status === 404 || error.status === 422)) return null;
    throw error;
  }
}
