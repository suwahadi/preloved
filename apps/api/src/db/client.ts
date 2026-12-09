import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getEnv } from "../config/env";
import * as schema from "./schema";

export type Database = ReturnType<typeof createDatabase>["db"];
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type DbExecutor = Database | Transaction;

export function createDatabase(url: string, max: number) {
  const client = postgres(url, {
    max,
    prepare: true,
    onnotice: () => undefined,
    connection: { timezone: "Asia/Jakarta" },
  });
  const db = drizzle(client, { schema, casing: "snake_case" });
  return { client, db };
}

let instance: ReturnType<typeof createDatabase> | undefined;

function getInstance(): ReturnType<typeof createDatabase> {
  if (!instance) {
    const env = getEnv();
    instance = createDatabase(env.DATABASE_URL, env.DATABASE_POOL_MAX);
  }
  return instance;
}

export const db: Database = new Proxy({} as Database, {
  get(_target, property) {
    const target = getInstance().db as unknown as Record<string | symbol, unknown>;
    const value = target[property];
    return typeof value === "function" ? value.bind(target) : value;
  },
});

export function getSqlClient() {
  return getInstance().client;
}

export async function closeDatabase(): Promise<void> {
  if (instance) {
    await instance.client.end({ timeout: 5 });
    instance = undefined;
  }
}
