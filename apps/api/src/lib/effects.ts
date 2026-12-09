import { eq } from "drizzle-orm";
import { db } from "../db/client";
import { users } from "../db/schema";
import { queueEmail } from "./email/service";
import type { EmailTemplateName, TemplateData } from "./email/templates";
import { type JobName, type JobPayload, jobs } from "./jobs/queue";
import { logger } from "./logger";

export type Effect = () => Promise<void>;

export async function runEffects(effects: Effect[]): Promise<void> {
  for (const effect of effects) {
    try {
      await effect();
    } catch (error) {
      logger.error("effect_failed", { error: error instanceof Error ? error.message : String(error) });
    }
  }
}

export function emailEffect(userId: string, template: EmailTemplateName, data: TemplateData): Effect {
  return async () => {
    const [user] = await db
      .select({ email: users.email, status: users.status })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!user || user.status === "deleted") return;
    await queueEmail({ to: user.email, template, userId, data });
  };
}

export function jobEffect(name: JobName, data: JobPayload, startAfter: Date, singletonKey: string): Effect {
  return () => jobs().send(name, data, { startAfter, singletonKey });
}
