import { afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import {
  type Effect,
  effectTransaction,
  emailEffect,
  notifyEffectOf,
  OUTBOX_MAX_ATTEMPTS,
  runEffects,
  sweepOutbox,
} from "../../src/lib/effects";
import { handleEmailSendJob } from "../../src/lib/email/service";
import { type JobQueue, MemoryQueue, setJobQueue } from "../../src/lib/jobs/queue";
import { setClockForTesting } from "../../src/lib/time/clock";
import { registerUser } from "../helpers/client";
import { getHarness, type Harness } from "../helpers/harness";

let harness: Harness;

class FailingQueue extends MemoryQueue implements JobQueue {
  override async send(): Promise<void> {
    throw new Error("queue unavailable");
  }
}

beforeAll(async () => {
  harness = await getHarness();
});

beforeEach(async () => {
  await harness.reset();
});

afterEach(() => {
  setJobQueue(harness.queue);
  setClockForTesting(undefined);
});

type OutboxRow = { kind: string; attempts: number; processed_at: Date | null; failed_at: Date | null };

async function outboxRows(): Promise<OutboxRow[]> {
  return harness.sql<OutboxRow[]>`
    select kind, attempts, processed_at, failed_at from outbox_effects order by created_at, kind
  `;
}

async function notificationTitles(userId: string): Promise<string[]> {
  const rows = await harness.sql<Array<{ title: string }>>`
    select title from notifications where user_id = ${userId} order by created_at
  `;
  return rows.map((row) => row.title);
}

function sampleEffects(userId: string): Effect[] {
  return [
    notifyEffectOf([
      { userId, type: "order", title: "Pesanan baru", body: "Ada pesanan.", data: { url: "/" } },
    ]),
    emailEffect(userId, "password_changed", {}),
  ];
}

describe("outbox effects", () => {
  test("effects staged in a committed transaction are delivered once", async () => {
    const user = await registerUser(harness, { name: "Outbox Commit" });
    await harness.deliverEmails();
    harness.emails.length = 0;
    const effects = sampleEffects(user.userId);
    await effectTransaction(effects, async () => undefined);
    expect((await outboxRows()).map((row) => row.processed_at)).toEqual([null, null]);

    await runEffects(effects);
    const rows = await outboxRows();
    expect(rows.every((row) => row.processed_at !== null && row.attempts === 1)).toBe(true);
    expect(await notificationTitles(user.userId)).toEqual(["Pesanan baru"]);
    const emails = await harness.deliverEmails();
    expect(emails.filter((email) => email.to === user.email).map((email) => email.subject)).toEqual([
      "Password kamu sudah diganti",
    ]);

    await runEffects(effects);
    await sweepOutbox();
    expect(await notificationTitles(user.userId)).toHaveLength(1);
  });

  test("a rolled back transaction leaves no effect behind", async () => {
    const user = await registerUser(harness, { name: "Outbox Rollback" });
    const effects = sampleEffects(user.userId);
    await expect(
      effectTransaction(effects, async () => {
        throw new Error("rollback");
      }),
    ).rejects.toThrow("rollback");
    expect(await outboxRows()).toEqual([]);
    expect(await sweepOutbox()).toEqual({ processed: 0, removed: 0 });
    expect(await notificationTitles(user.userId)).toEqual([]);
  });

  test("a failed delivery is retried by the sweep after its backoff", async () => {
    const user = await registerUser(harness, { name: "Outbox Retry" });
    await harness.deliverEmails();
    harness.emails.length = 0;
    const start = new Date("2026-12-10T10:00:00+07:00");
    setClockForTesting(start);
    setJobQueue(new FailingQueue());
    await runEffects([emailEffect(user.userId, "password_changed", {})]);
    let [row] = await outboxRows();
    expect(row?.attempts).toBe(1);
    expect(row?.processed_at).toBeNull();

    setJobQueue(harness.queue);
    expect((await sweepOutbox()).processed).toBe(0);
    setClockForTesting(new Date(start.getTime() + 61_000));
    expect((await sweepOutbox()).processed).toBe(1);
    [row] = await outboxRows();
    expect(row?.attempts).toBe(2);
    expect(row?.processed_at).not.toBeNull();
    expect((await harness.deliverEmails()).map((email) => email.to)).toEqual([user.email]);
  });

  test("a delivery that keeps failing stops after the maximum attempts", async () => {
    const user = await registerUser(harness, { name: "Outbox Exhausted" });
    let clock = new Date("2026-12-10T10:00:00+07:00");
    setClockForTesting(clock);
    setJobQueue(new FailingQueue());
    await runEffects([emailEffect(user.userId, "password_changed", {})]);
    for (let attempt = 2; attempt <= OUTBOX_MAX_ATTEMPTS + 2; attempt += 1) {
      clock = new Date(clock.getTime() + 61 * 60_000);
      setClockForTesting(clock);
      await sweepOutbox();
    }
    const [row] = await outboxRows();
    expect(row?.attempts).toBe(OUTBOX_MAX_ATTEMPTS);
    expect(row?.failed_at).not.toBeNull();
  });
});

describe("email send job", () => {
  test("does not send an email whose log is already sent", async () => {
    const user = await registerUser(harness, { name: "Email Once" });
    await harness.deliverEmails();
    harness.emails.length = 0;
    await runEffects([emailEffect(user.userId, "password_changed", {})]);
    const [job] = harness.queue.find("email.send");
    expect(job).toBeDefined();
    await handleEmailSendJob(job?.data ?? {});
    await handleEmailSendJob(job?.data ?? {});
    expect(harness.emails).toHaveLength(1);
    const logs = await harness.sql<Array<{ status: string }>>`
      select status from email_logs where template = 'password_changed'
    `;
    expect(logs.map((log) => log.status)).toEqual(["sent"]);
  });
});
