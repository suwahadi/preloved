import "server-only";
import type { AppType } from "@preloved/api/app-type";
import { hc, type InferResponseType } from "hono/client";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { serverEnv } from "../server-env";
import { unwrap } from "./errors";

const baseUrl = () => `${serverEnv.apiInternalUrl}/api/v1`;

export const publicApi = hc<AppType>(baseUrl());

export async function sessionApi() {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const forwarded: Record<string, string> = {};
  const cookieHeader = cookieStore.toString();
  if (cookieHeader) forwarded.cookie = cookieHeader;
  const forwardedFor = headerStore.get("x-forwarded-for");
  if (forwardedFor) forwarded["x-forwarded-for"] = forwardedFor;
  const userAgent = headerStore.get("user-agent");
  if (userAgent) forwarded["user-agent"] = userAgent;
  return hc<AppType>(baseUrl(), { headers: forwarded, init: { cache: "no-store" } });
}

type MeClient = Awaited<ReturnType<typeof sessionApi>>["auth"]["me"]["$get"];
export type CurrentUser = InferResponseType<MeClient, 200>["data"];

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const cookieStore = await cookies();
  if (!cookieStore.has("sid")) return null;
  try {
    const client = await sessionApi();
    const body = await unwrap(client.auth.me.$get());
    return body.data;
  } catch {
    return null;
  }
});
