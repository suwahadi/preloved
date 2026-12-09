import postgres from "postgres";
import { createApp } from "../../src/app";
import { runMigrations } from "../../src/cli/migrate";
import { seedMasterData } from "../../src/cli/seed-master";
import { jobDefinitions } from "../../src/jobs/registry";
import { registerAllJobs } from "../../src/jobs/setup";
import { type EmailSender, setEmailSender } from "../../src/lib/email/service";
import { MemoryQueue, setJobQueue } from "../../src/lib/jobs/queue";
import { resetMetrics } from "../../src/lib/metrics";
import { resetRateLimits } from "../../src/lib/rate-limit";
import { MemoryObjectStorage, setStorage } from "../../src/lib/storage";
import { setClockForTesting } from "../../src/lib/time/clock";
import { resetLoginThrottle } from "../../src/modules/auth/login-throttle";
import { setTurnstileVerifier } from "../../src/modules/auth/turnstile";
import { invalidateSettingsCache } from "../../src/modules/settings/service";

export type SentEmail = { to: string; subject: string; html: string; text: string };

export type Harness = {
  app: ReturnType<typeof createApp>;
  queue: MemoryQueue;
  storage: MemoryObjectStorage;
  emails: SentEmail[];
  reset: () => Promise<void>;
  sql: postgres.Sql;
  deliverEmails: () => Promise<SentEmail[]>;
};

let migrated = false;
let harness: Harness | undefined;

const preservedTables = new Set(["provinces", "cities", "__drizzle_migrations"]);

export async function getHarness(): Promise<Harness> {
  if (harness) return harness;
  const migratorUrl = process.env.DATABASE_MIGRATOR_URL as string;
  if (!migrated) {
    await runMigrations(migratorUrl);
    migrated = true;
  }
  const sql = postgres(migratorUrl, { max: 2, onnotice: () => undefined });
  const queue = new MemoryQueue();
  const storage = new MemoryObjectStorage();
  const emails: SentEmail[] = [];
  const sender: EmailSender = async (message) => {
    emails.push(message);
    return { messageId: `test-${emails.length}` };
  };
  setJobQueue(queue);
  setStorage(storage);
  setEmailSender(sender);
  setTurnstileVerifier(async (token) => token === "turnstile-ok");
  registerAllJobs();
  await queue.start(jobDefinitions());

  const truncateAll = async () => {
    const tables = await sql<{ tablename: string }[]>`
      select tablename from pg_tables where schemaname = 'public'
    `;
    const names = tables.map((row) => row.tablename).filter((name) => !preservedTables.has(name));
    if (names.length > 0) {
      await sql.unsafe(
        `truncate table ${names.map((name) => `"${name}"`).join(", ")} restart identity cascade`,
      );
    }
  };

  await truncateAll();
  await seedMasterData({ includeLocations: true });

  harness = {
    app: createApp(),
    queue,
    storage,
    emails,
    sql,
    reset: async () => {
      await truncateAll();
      invalidateSettingsCache();
      await seedMasterData({ includeLocations: false });
      queue.clear();
      emails.length = 0;
      storage.buckets.public.clear();
      storage.buckets.private.clear();
      storage.failDeletes = false;
      resetRateLimits();
      resetLoginThrottle();
      resetMetrics();
      invalidateSettingsCache();
      setClockForTesting(undefined);
    },
    deliverEmails: async () => {
      await queue.drain("email.send");
      return emails;
    },
  };
  return harness;
}
