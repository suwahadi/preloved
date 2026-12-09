import { createApp } from "./app";
import { getEnv } from "./config/env";
import { closeDatabase } from "./db/client";
import { jobDefinitions } from "./jobs/registry";
import { registerAllJobs } from "./jobs/setup";
import { PgBossQueue, setJobQueue } from "./lib/jobs/queue";
import { logger } from "./lib/logger";
import { initSentry } from "./lib/sentry";
import { loadSettings } from "./modules/settings/service";

const env = getEnv();
initSentry();
await loadSettings();
registerAllJobs();

const queue = new PgBossQueue(env.DATABASE_URL);
setJobQueue(queue);
if (env.JOBS_ENABLED) {
  await queue.start(jobDefinitions());
  logger.info("jobs_started", { count: jobDefinitions().length });
}

const app = createApp();

const server = Bun.serve({
  port: env.PORT,
  hostname: "0.0.0.0",
  idleTimeout: 120,
  fetch: app.fetch,
});

logger.info("api_started", { port: server.port, env: env.APP_ENV });

async function shutdown(signal: string): Promise<void> {
  logger.info("api_stopping", { signal });
  await server.stop();
  await queue.stop();
  await closeDatabase();
  process.exit(0);
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
