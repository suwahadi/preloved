import { createRoute, z } from "@hono/zod-openapi";
import { sql } from "drizzle-orm";
import { db } from "../../db/client";
import { jobs } from "../../lib/jobs/queue";
import { createRouter, jsonContent } from "../../lib/openapi";
import { getStorage } from "../../lib/storage";

const HealthSchema = z.object({ data: z.object({ status: z.literal("ok") }) });
const ReadySchema = z.object({
  data: z.object({
    status: z.enum(["ok", "degraded"]),
    checks: z.object({ database: z.boolean(), storage: z.boolean(), jobs: z.boolean() }),
  }),
});

async function check(fn: () => Promise<boolean>): Promise<boolean> {
  try {
    return await Promise.race([
      fn(),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 3000)),
    ]);
  } catch {
    return false;
  }
}

export async function readinessChecks() {
  const [database, storage, jobQueue] = await Promise.all([
    check(async () => {
      await db.execute(sql`select 1`);
      return true;
    }),
    check(() => getStorage().healthCheck()),
    check(() => jobs().isHealthy()),
  ]);
  return { database, storage, jobs: jobQueue };
}

export const healthRoutes = createRouter()
  .openapi(
    createRoute({
      method: "get",
      path: "/health",
      tags: ["Health"],
      responses: { 200: jsonContent(HealthSchema, "Proses hidup") },
    }),
    (c) => {
      c.header("Cache-Control", "no-store");
      return c.json({ data: { status: "ok" as const } }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/ready",
      tags: ["Health"],
      responses: { 200: jsonContent(ReadySchema, "Siap"), 503: jsonContent(ReadySchema, "Belum siap") },
    }),
    async (c) => {
      const checks = await readinessChecks();
      const healthy = checks.database && checks.storage && checks.jobs;
      c.header("Cache-Control", "no-store");
      if (healthy) return c.json({ data: { status: "ok" as const, checks } }, 200);
      return c.json({ data: { status: "degraded" as const, checks } }, 503);
    },
  );
