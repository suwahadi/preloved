import { describe, expect, test } from "bun:test";
import { createReadinessWatcher } from "../../src/modules/health/watcher";

const healthy = { database: true, storage: true, jobs: true };
const broken = { database: false, storage: true, jobs: true };

describe("readiness watcher", () => {
  test("alerts once after consecutive failures and once on recovery", async () => {
    const results = [broken, broken, healthy, broken, broken, broken, broken, healthy, healthy];
    const alerts: string[] = [];
    const watcher = createReadinessWatcher({
      check: async () => results.shift() ?? healthy,
      alert: async (subject, body) => {
        alerts.push(`${subject}|${body}`);
      },
    });
    for (let index = 0; index < 9; index += 1) await watcher.tick();
    expect(alerts).toHaveLength(2);
    expect(alerts[0]).toContain("API tidak siap");
    expect(alerts[0]).toContain("database");
    expect(alerts[1]).toContain("API pulih");
  });
});
