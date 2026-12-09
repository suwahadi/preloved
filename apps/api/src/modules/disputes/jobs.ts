import type { JobPayload } from "../../lib/jobs/queue";
import { handleReturnDeadlines, handleSellerResponseDeadline } from "./admin";

function disputeIdOf(data: JobPayload): string | null {
  const value = (data as Record<string, unknown>).dispute_id;
  return typeof value === "string" ? value : null;
}

export async function handleSellerResponseDeadlineJob(data: JobPayload): Promise<void> {
  const id = disputeIdOf(data);
  if (id) await handleSellerResponseDeadline(id);
}

export async function handleReturnDeadlinesJob(data: JobPayload): Promise<void> {
  const id = disputeIdOf(data);
  if (id) await handleReturnDeadlines(id);
}
