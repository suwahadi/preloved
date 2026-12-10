import { and, eq, isNull, lt, lte } from "drizzle-orm";
import { db, type Transaction } from "../db/client";
import { outboxEffects, users } from "../db/schema";
import { deliverAdminAlert, deliverNotifications, type NotifyInput } from "../modules/notifications/service";
import { queueEmail } from "./email/service";
import type { EmailTemplateName, TemplateData } from "./email/templates";
import { type JobName, type JobPayload, jobs } from "./jobs/queue";
import { logger } from "./logger";
import { captureException } from "./sentry";
import { now } from "./time/clock";

export type EmailEffect = { kind: "email"; userId: string; template: EmailTemplateName; data: TemplateData };
export type NotifyEffect = { kind: "notify"; items: NotifyInput[] };
export type AdminAlertEffect = { kind: "admin_alert"; subject: string; body: string; path: string };
export type JobEffect = {
  kind: "job";
  name: JobName;
  data: JobPayload;
  startAfter: string;
  singletonKey: string;
};
export type DurableEffect = EmailEffect | NotifyEffect | AdminAlertEffect | JobEffect;
export type LiveEffect = () => Promise<void>;
export type Effect = DurableEffect | LiveEffect;

export const OUTBOX_MAX_ATTEMPTS = 8;
const OUTBOX_LEASE_MS = 5 * 60_000;
const OUTBOX_RETENTION_MS = 7 * 24 * 60 * 60_000;
const OUTBOX_SWEEP_BATCH = 100;

const stagedIds = new WeakMap<DurableEffect, string>();

function isDurable(effect: Effect): effect is DurableEffect {
  return typeof effect !== "function";
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function emailEffect(userId: string, template: EmailTemplateName, data: TemplateData): EmailEffect {
  return { kind: "email", userId, template, data };
}

export function notifyEffectOf(items: NotifyInput[]): NotifyEffect {
  return { kind: "notify", items };
}

export function securityNoticeEffect(
  userId: string,
  title: string,
  body: string,
  path = "/account/security",
): NotifyEffect {
  return notifyEffectOf([{ userId, type: "security", title, body, data: { url: path } }]);
}

export function adminAlertEffectOf(subject: string, body: string, path: string): AdminAlertEffect {
  return { kind: "admin_alert", subject, body, path };
}

export function jobEffect(
  name: JobName,
  data: JobPayload,
  startAfter: Date,
  singletonKey: string,
): JobEffect {
  return { kind: "job", name, data, startAfter: startAfter.toISOString(), singletonKey };
}

function payloadOf(effect: DurableEffect): Record<string, unknown> {
  const { kind: _kind, ...payload } = effect;
  return payload;
}

async function insertOutbox(executor: Transaction | typeof db, effects: DurableEffect[]): Promise<void> {
  const pending = effects.filter((effect) => !stagedIds.has(effect));
  if (pending.length === 0) return;
  const rows = await executor
    .insert(outboxEffects)
    .values(pending.map((effect) => ({ kind: effect.kind, payload: payloadOf(effect), availableAt: now() })))
    .returning({ id: outboxEffects.id });
  rows.forEach((row, index) => {
    const effect = pending[index];
    if (effect) stagedIds.set(effect, row.id);
  });
}

export async function stageEffects(tx: Transaction, effects: Effect[]): Promise<void> {
  await insertOutbox(tx, effects.filter(isDurable));
}

export function effectTransaction<T>(effects: Effect[], work: (tx: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    const value = await work(tx);
    await stageEffects(tx, effects);
    return value;
  });
}

async function executeEmail(payload: Record<string, unknown>): Promise<void> {
  const userId = String(payload.userId);
  const [user] = await db
    .select({ email: users.email, status: users.status })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user || user.status === "deleted") return;
  await queueEmail({
    to: user.email,
    template: payload.template as EmailTemplateName,
    userId,
    data: (payload.data ?? {}) as TemplateData,
  });
}

async function executeEffect(kind: string, payload: Record<string, unknown>): Promise<void> {
  switch (kind) {
    case "email":
      await executeEmail(payload);
      return;
    case "notify":
      await deliverNotifications((payload.items ?? []) as NotifyInput[]);
      return;
    case "admin_alert":
      await deliverAdminAlert(String(payload.subject), String(payload.body), String(payload.path));
      return;
    case "job":
      await jobs().send(payload.name as JobName, (payload.data ?? {}) as JobPayload, {
        startAfter: new Date(String(payload.startAfter)),
        singletonKey: String(payload.singletonKey),
      });
      return;
    default:
      throw new Error(`Unknown outbox effect kind: ${kind}`);
  }
}

function retryDelayMs(attempts: number): number {
  return Math.min(60, 2 ** Math.max(0, attempts - 1)) * 60_000;
}

export async function processOutboxEffect(id: string): Promise<boolean> {
  const claimedAt = now();
  const [row] = await db
    .update(outboxEffects)
    .set({ availableAt: new Date(claimedAt.getTime() + OUTBOX_LEASE_MS) })
    .where(
      and(
        eq(outboxEffects.id, id),
        isNull(outboxEffects.processedAt),
        isNull(outboxEffects.failedAt),
        lte(outboxEffects.availableAt, claimedAt),
      ),
    )
    .returning();
  if (!row) return false;
  const attempts = row.attempts + 1;
  try {
    await executeEffect(row.kind, row.payload);
    await db
      .update(outboxEffects)
      .set({ processedAt: now(), attempts, lastError: null })
      .where(eq(outboxEffects.id, row.id));
    return true;
  } catch (error) {
    const message = errorMessage(error).slice(0, 500);
    const exhausted = attempts >= OUTBOX_MAX_ATTEMPTS;
    await db
      .update(outboxEffects)
      .set({
        attempts,
        lastError: message,
        availableAt: new Date(now().getTime() + retryDelayMs(attempts)),
        failedAt: exhausted ? now() : null,
      })
      .where(eq(outboxEffects.id, row.id));
    logger.error("outbox_effect_failed", { id: row.id, kind: row.kind, attempts, error: message });
    if (exhausted) captureException(error, { outbox_id: row.id, kind: row.kind });
    return false;
  }
}

export async function runEffects(effects: Effect[]): Promise<void> {
  const durable = effects.filter(isDurable);
  try {
    await insertOutbox(db, durable);
  } catch (error) {
    logger.error("outbox_insert_failed", { error: errorMessage(error) });
  }
  for (const effect of effects) {
    try {
      if (!isDurable(effect)) {
        await effect();
        continue;
      }
      const id = stagedIds.get(effect);
      if (id) await processOutboxEffect(id);
      else await executeEffect(effect.kind, payloadOf(effect));
    } catch (error) {
      logger.error("effect_failed", { error: errorMessage(error) });
    }
  }
}

export async function sweepOutbox(): Promise<{ processed: number; removed: number }> {
  const current = now();
  const due = await db
    .select({ id: outboxEffects.id })
    .from(outboxEffects)
    .where(
      and(
        isNull(outboxEffects.processedAt),
        isNull(outboxEffects.failedAt),
        lte(outboxEffects.availableAt, current),
      ),
    )
    .orderBy(outboxEffects.availableAt)
    .limit(OUTBOX_SWEEP_BATCH);
  let processed = 0;
  for (const row of due) {
    if (await processOutboxEffect(row.id)) processed += 1;
  }
  const removed = await db
    .delete(outboxEffects)
    .where(lt(outboxEffects.processedAt, new Date(current.getTime() - OUTBOX_RETENTION_MS)))
    .returning({ id: outboxEffects.id });
  return { processed, removed: removed.length };
}
