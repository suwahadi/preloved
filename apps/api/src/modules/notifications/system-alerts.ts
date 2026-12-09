import { now } from "../../lib/time/clock";
import { alertAdmins } from "./service";

const HOUR_MS = 60 * 60 * 1000;
const INVALID_WEBHOOK_WINDOW_MS = 10 * 60 * 1000;
export const INVALID_WEBHOOK_THRESHOLD = 5;

const lastSent = new Map<string, number>();
const invalidWebhookTimes: number[] = [];

export function shouldSendAlert(key: string, cooldownMs = HOUR_MS): boolean {
  const at = now().getTime();
  const last = lastSent.get(key);
  if (last !== undefined && at - last < cooldownMs) return false;
  lastSent.set(key, at);
  return true;
}

export function resetSystemAlerts(): void {
  lastSent.clear();
  invalidWebhookTimes.length = 0;
}

export async function alertJobExhausted(jobName: string, error: string): Promise<void> {
  if (!shouldSendAlert(`job:${jobName}`)) return;
  await alertAdmins(
    "Job gagal setelah semua percobaan",
    `Job ${jobName} gagal setelah retry habis. Error: ${error.slice(0, 300)}`,
    "/admin",
  );
}

export async function recordInvalidWebhook(): Promise<void> {
  const at = now().getTime();
  invalidWebhookTimes.push(at);
  while ((invalidWebhookTimes[0] ?? at) < at - INVALID_WEBHOOK_WINDOW_MS) invalidWebhookTimes.shift();
  if (invalidWebhookTimes.length < INVALID_WEBHOOK_THRESHOLD) return;
  if (!shouldSendAlert("webhook:midtrans-invalid")) return;
  await alertAdmins(
    "Webhook Midtrans tidak valid berulang",
    `${invalidWebhookTimes.length} webhook dengan signature tidak valid dalam 10 menit terakhir. Periksa server key Midtrans dan kemungkinan percobaan pemalsuan.`,
    "/admin",
  );
}
