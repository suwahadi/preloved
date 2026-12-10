import { sql } from "drizzle-orm";
import { PgBoss } from "pg-boss";
import { db } from "../../db/client";
import { logger } from "../logger";
import { captureException } from "../sentry";

export type JobName =
  | "email.send"
  | "order.expire-payment"
  | "order.ship-deadline"
  | "order.ship-deadline-reminder"
  | "order.auto-complete-reminder"
  | "order.auto-complete"
  | "order.sweep-timers"
  | "offer.expire"
  | "offer.accepted-expire"
  | "offer.accepted-expiring-reminder"
  | "dispute.seller-response-deadline"
  | "dispute.return-deadlines"
  | "product.update-location"
  | "product.reindex-search"
  | "media.delete-objects"
  | "media.orphan-sweep"
  | "payment.reconcile-pending"
  | "wallet.reconcile"
  | "chat.unread-digest"
  | "session.cleanup"
  | "token.cleanup"
  | "idempotency.cleanup"
  | "bank.reencrypt"
  | "reports.daily-summary"
  | "system.health-check"
  | "outbox.sweep";

export type JobPayload = Record<string, unknown>;
export type JobHandler = (data: JobPayload) => Promise<void>;
export type SendOptions = { startAfter?: Date; singletonKey?: string };

export type JobDefinition = {
  name: JobName;
  handler: JobHandler;
  retryLimit?: number;
  retryBackoff?: boolean;
  cron?: string;
};

export interface JobQueue {
  send(name: JobName, data: JobPayload, options?: SendOptions): Promise<void>;
  start(definitions: JobDefinition[]): Promise<void>;
  stop(): Promise<void>;
  isHealthy(): Promise<boolean>;
  failedCount(): Promise<number>;
}

export const JOB_TIME_ZONE = "Asia/Jakarta";

export type JobExhaustedHandler = (name: JobName, error: string) => Promise<void>;

let exhaustedHandler: JobExhaustedHandler | null = null;

export function setJobExhaustedHandler(handler: JobExhaustedHandler | null): void {
  exhaustedHandler = handler;
}

export function notifyJobExhausted(name: JobName, error: unknown): void {
  if (!exhaustedHandler) return;
  const message = error instanceof Error ? error.message : String(error);
  exhaustedHandler(name, message).catch((failure: unknown) => {
    logger.error("job_exhausted_alert_failed", {
      job: name,
      error: failure instanceof Error ? failure.message : String(failure),
    });
  });
}

export class PgBossQueue implements JobQueue {
  readonly #boss: PgBoss;
  #started = false;

  constructor(connectionString: string) {
    this.#boss = new PgBoss({
      connectionString,
      schema: "pgboss",
      createSchema: false,
      application_name: "preloved-api",
    });
    this.#boss.on("error", (error) => {
      logger.error("pgboss_error", { error: error.message });
      captureException(error);
    });
  }

  async start(definitions: JobDefinition[]): Promise<void> {
    await this.#boss.start();
    this.#started = true;
    for (const definition of definitions) {
      await this.#boss.createQueue(definition.name, {
        retryLimit: definition.retryLimit ?? 3,
        retryBackoff: definition.retryBackoff ?? true,
        retryDelay: 30,
      });
      await this.#boss.work<JobPayload>(definition.name, async (jobs) => {
        for (const job of jobs) {
          try {
            await definition.handler(job.data ?? {});
          } catch (error) {
            logger.error("job_failed", {
              job: definition.name,
              job_id: job.id,
              retry_count: job.retryCount,
              error: error instanceof Error ? error.message : String(error),
            });
            if (job.retryCount >= (definition.retryLimit ?? 3)) {
              captureException(error, { job: definition.name, job_id: job.id });
              notifyJobExhausted(definition.name, error);
            }
            throw error;
          }
        }
      });
      if (definition.cron) {
        await this.#boss.schedule(definition.name, definition.cron, {}, { tz: JOB_TIME_ZONE });
      }
    }
  }

  async send(name: JobName, data: JobPayload, options: SendOptions = {}): Promise<void> {
    if (!this.#started) {
      logger.warn("job_queue_not_started", { job: name });
      return;
    }
    const sendOptions: { startAfter?: Date; singletonKey?: string } = {};
    if (options.startAfter) sendOptions.startAfter = options.startAfter;
    if (options.singletonKey) sendOptions.singletonKey = options.singletonKey;
    await this.#boss.send(name, data, sendOptions);
  }

  async stop(): Promise<void> {
    if (this.#started) await this.#boss.stop({ graceful: true, timeout: 10_000 });
    this.#started = false;
  }

  async isHealthy(): Promise<boolean> {
    if (!this.#started) return false;
    try {
      return await this.#boss.isInstalled();
    } catch {
      return false;
    }
  }

  async failedCount(): Promise<number> {
    const rows = (await db.execute(
      sql`select count(*)::int as count from pgboss.job where state = 'failed' and completed_on > now() - interval '24 hours'`,
    )) as unknown as Array<{ count: number }>;
    return Number(rows[0]?.count ?? 0);
  }
}

export type QueuedJob = { name: JobName; data: JobPayload; options: SendOptions };

export class MemoryQueue implements JobQueue {
  readonly jobs: QueuedJob[] = [];
  readonly handlers = new Map<JobName, JobHandler>();

  async send(name: JobName, data: JobPayload, options: SendOptions = {}): Promise<void> {
    this.jobs.push({ name, data, options });
  }

  async start(definitions: JobDefinition[]): Promise<void> {
    for (const definition of definitions) this.handlers.set(definition.name, definition.handler);
  }

  async stop(): Promise<void> {
    this.jobs.length = 0;
  }

  async isHealthy(): Promise<boolean> {
    return true;
  }

  async failedCount(): Promise<number> {
    return 0;
  }

  find(name: JobName): QueuedJob[] {
    return this.jobs.filter((job) => job.name === name);
  }

  clear(): void {
    this.jobs.length = 0;
  }

  async run(name: JobName, data: JobPayload = {}): Promise<void> {
    const handler = this.handlers.get(name);
    if (!handler) throw new Error(`No handler registered for ${name}`);
    await handler(data);
  }

  async drain(name?: JobName): Promise<number> {
    let processed = 0;
    while (true) {
      const index = this.jobs.findIndex((job) => !name || job.name === name);
      if (index === -1) break;
      const [job] = this.jobs.splice(index, 1);
      if (!job) break;
      await this.run(job.name, job.data);
      processed += 1;
    }
    return processed;
  }
}

let activeQueue: JobQueue = new MemoryQueue();

export function setJobQueue(queue: JobQueue): void {
  activeQueue = queue;
}

export function jobs(): JobQueue {
  return activeQueue;
}
