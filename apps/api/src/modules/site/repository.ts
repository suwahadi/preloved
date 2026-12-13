import { inArray, sql } from "drizzle-orm";
import { type DbExecutor, db, type Transaction } from "../../db/client";
import { platformSettings } from "../../db/schema";
import { now } from "../../lib/time/clock";

export const siteKeys = {
  supportWhatsapp: "site.support_whatsapp",
  supportEmail: "site.support_email",
  welcomeImage: "site.welcome_image_media_id",
} as const;

export type SiteKey = (typeof siteKeys)[keyof typeof siteKeys];

export type SiteValues = {
  supportWhatsapp: string | null;
  supportEmail: string | null;
  welcomeImageMediaId: string | null;
};

const allKeys = Object.values(siteKeys);

function text(value: unknown): string | null {
  return typeof value === "string" && value !== "" ? value : null;
}

function toValues(rows: Array<{ key: string; value: unknown }>): SiteValues {
  const byKey = new Map(rows.map((row) => [row.key, row.value]));
  return {
    supportWhatsapp: text(byKey.get(siteKeys.supportWhatsapp)),
    supportEmail: text(byKey.get(siteKeys.supportEmail)),
    welcomeImageMediaId: text(byKey.get(siteKeys.welcomeImage)),
  };
}

export async function read(executor: DbExecutor = db): Promise<SiteValues> {
  const rows = await executor
    .select({ key: platformSettings.key, value: platformSettings.value })
    .from(platformSettings)
    .where(inArray(platformSettings.key, allKeys));
  return toValues(rows);
}

export async function lock(tx: Transaction): Promise<SiteValues> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('platform_settings:site'))`);
  return read(tx);
}

export async function write(
  tx: Transaction,
  key: SiteKey,
  value: string | null,
  adminId: string,
): Promise<void> {
  const json = sql`${JSON.stringify(value)}::jsonb`;
  const timestamp = now();
  await tx
    .insert(platformSettings)
    .values({ key, value: json, updatedBy: adminId, updatedAt: timestamp })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: { value: json, updatedBy: adminId, updatedAt: timestamp },
    });
}
