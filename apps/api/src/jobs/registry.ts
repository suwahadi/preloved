import { and, isNotNull, lt, or } from "drizzle-orm";
import { db } from "../db/client";
import { idempotencyKeys, sessions, userTokens } from "../db/schema";
import { sweepOutbox } from "../lib/effects";
import { handleEmailSendJob } from "../lib/email/service";
import type { JobDefinition } from "../lib/jobs/queue";
import { logger } from "../lib/logger";
import { now } from "../lib/time/clock";

const DAY_MS = 24 * 60 * 60_000;

async function cleanupSessions(): Promise<void> {
  const cutoff = new Date(now().getTime() - 30 * DAY_MS);
  const removed = await db
    .delete(sessions)
    .where(
      or(lt(sessions.expiresAt, cutoff), and(isNotNull(sessions.revokedAt), lt(sessions.revokedAt, cutoff))),
    )
    .returning({ id: sessions.id });
  logger.info("session_cleanup", { removed: removed.length });
}

async function cleanupTokens(): Promise<void> {
  const cutoff = new Date(now().getTime() - 7 * DAY_MS);
  const removed = await db
    .delete(userTokens)
    .where(lt(userTokens.expiresAt, cutoff))
    .returning({ id: userTokens.id });
  logger.info("token_cleanup", { removed: removed.length });
}

async function cleanupIdempotencyKeys(): Promise<void> {
  const removed = await db
    .delete(idempotencyKeys)
    .where(lt(idempotencyKeys.expiresAt, now()))
    .returning({ id: idempotencyKeys.id });
  logger.info("idempotency_cleanup", { removed: removed.length });
}

async function sweepOutboxJob(): Promise<void> {
  const result = await sweepOutbox();
  if (result.processed > 0 || result.removed > 0) logger.info("outbox_sweep", result);
}

const extraDefinitions: JobDefinition[] = [];

export function registerJobDefinitions(definitions: JobDefinition[]): void {
  for (const definition of definitions) {
    const index = extraDefinitions.findIndex((existing) => existing.name === definition.name);
    if (index >= 0) extraDefinitions.splice(index, 1, definition);
    else extraDefinitions.push(definition);
  }
}

export function jobDefinitions(): JobDefinition[] {
  const core: JobDefinition[] = [
    { name: "email.send", handler: handleEmailSendJob, retryLimit: 5, retryBackoff: true },
    { name: "session.cleanup", handler: cleanupSessions, cron: "0 4 * * *" },
    { name: "token.cleanup", handler: cleanupTokens, cron: "15 4 * * *" },
    { name: "idempotency.cleanup", handler: cleanupIdempotencyKeys, cron: "30 4 * * *" },
    { name: "outbox.sweep", handler: sweepOutboxJob, retryLimit: 0, cron: "* * * * *" },
  ];
  const names = new Set(core.map((definition) => definition.name));
  return [...core, ...extraDefinitions.filter((definition) => !names.has(definition.name))];
}
