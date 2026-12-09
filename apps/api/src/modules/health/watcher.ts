import { sendAdminAlertDirect } from "../../lib/email/service";
import { logger } from "../../lib/logger";
import { readinessChecks } from "./routes";

type Checks = { database: boolean; storage: boolean; jobs: boolean };

export type ReadinessWatcher = { tick(): Promise<void> };

const failureThreshold = 3;

function failedChecks(checks: Checks): string[] {
  return (Object.keys(checks) as Array<keyof Checks>).filter((name) => !checks[name]);
}

export function createReadinessWatcher(options: {
  check: () => Promise<Checks>;
  alert: (subject: string, body: string) => Promise<unknown>;
  threshold?: number;
}): ReadinessWatcher {
  const threshold = options.threshold ?? failureThreshold;
  let failures = 0;
  let alerted = false;
  return {
    async tick() {
      const checks = await options.check();
      const failed = failedChecks(checks);
      if (failed.length === 0) {
        if (alerted) {
          await options.alert("API pulih", "Semua cek kesiapan (/ready) kembali sehat.");
          logger.info("readiness_recovered");
        }
        failures = 0;
        alerted = false;
        return;
      }
      failures += 1;
      logger.warn("readiness_failed", { failed, consecutive: failures });
      if (failures >= threshold && !alerted) {
        alerted = true;
        await options.alert(
          "API tidak siap",
          `Cek /ready gagal ${failures} kali berturut-turut. Komponen bermasalah: ${failed.join(", ")}.`,
        );
      }
    },
  };
}

export function startReadinessWatcher(intervalMs = 60_000): () => void {
  const watcher = createReadinessWatcher({ check: readinessChecks, alert: sendAdminAlertDirect });
  let running = false;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    watcher
      .tick()
      .catch((error: unknown) => {
        logger.error("readiness_watcher_failed", {
          error: error instanceof Error ? error.message : String(error),
        });
      })
      .finally(() => {
        running = false;
      });
  }, intervalMs);
  return () => clearInterval(timer);
}
