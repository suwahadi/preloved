import "server-only";
import type { InferResponseType } from "hono/client";
import { unwrap } from "./errors";
import { sessionApi } from "./server";

type Client = Awaited<ReturnType<typeof sessionApi>>;
export type Profile = InferResponseType<Client["users"]["me"]["$get"], 200>["data"];
export type SessionItem = InferResponseType<Client["users"]["me"]["sessions"]["$get"], 200>["data"][number];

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
