import { afterEach, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { eventHub } from "../../src/lib/events/hub";
import { notifyJobExhausted, setJobExhaustedHandler } from "../../src/lib/jobs/queue";
import { setClockForTesting } from "../../src/lib/time/clock";
import {
  alertJobExhausted,
  INVALID_WEBHOOK_THRESHOLD,
  recordInvalidWebhook,
  resetSystemAlerts,
} from "../../src/modules/notifications/system-alerts";
import { makeAdmin, registerUser } from "../helpers/client";
import { getHarness, type Harness } from "../helpers/harness";

let harness: Harness;

beforeAll(async () => {
  harness = await getHarness();
});

beforeEach(async () => {
  await harness.reset();
  eventHub().reset();
  resetSystemAlerts();
});

afterEach(() => {
  setClockForTesting(undefined);
  setJobExhaustedHandler(null);
});

async function adminAlerts(): Promise<string[]> {
  const rows = await harness.sql<
    Array<{ title: string }>
  >`select title from notifications where type = 'admin_alert' order by created_at`;
  return rows.map((row) => row.title);
}

describe("system alerts", () => {
  test("repeated invalid webhooks alert admins once per hour", async () => {
    const admin = await registerUser(harness, { name: "Admin Alert" });
    await makeAdmin(harness, admin.userId);
    const start = new Date("2026-12-09T10:00:00+07:00");
    setClockForTesting(start);
    for (let index = 0; index < INVALID_WEBHOOK_THRESHOLD - 1; index += 1) await recordInvalidWebhook();
    expect(await adminAlerts()).toEqual([]);
    await recordInvalidWebhook();
    await recordInvalidWebhook();
    expect(await adminAlerts()).toEqual(["Webhook Midtrans tidak valid berulang"]);

    setClockForTesting(new Date(start.getTime() + 2 * 60 * 60 * 1000));
    await recordInvalidWebhook();
    expect(await adminAlerts()).toHaveLength(1);
  });

  test("exhausted jobs alert admins with a per-job cooldown", async () => {
    const admin = await registerUser(harness, { name: "Admin Job" });
    await makeAdmin(harness, admin.userId);
    setJobExhaustedHandler(alertJobExhausted);
    await alertJobExhausted("email.send", "Brevo responded with 500");
    await alertJobExhausted("email.send", "Brevo responded with 500");
    await alertJobExhausted("wallet.reconcile", "timeout");
    expect(await adminAlerts()).toEqual([
      "Job gagal setelah semua percobaan",
      "Job gagal setelah semua percobaan",
    ]);
    notifyJobExhausted("order.auto-complete", new Error("boom"));
    await Bun.sleep(50);
    expect(await adminAlerts()).toHaveLength(3);
  });
});
