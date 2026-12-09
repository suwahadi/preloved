import { z } from "@hono/zod-openapi";
import { type SQL, sql } from "drizzle-orm";
import { type DbExecutor, db } from "../../db/client";
import { platformSettings } from "../../db/schema";
import { now } from "../../lib/time/clock";

const nullableInteger = (min: number) => z.number().int().min(min).nullable();

export const platformSettingsSchema = z.object({
  platform_fee_percent: z.number().min(0).max(30).multipleOf(0.01),
  platform_fee_flat_idr: z.number().int().min(0),
  platform_fee_max_idr: nullableInteger(0),
  payment_expiry_minutes: z.number().int().min(10).max(1440),
  ship_deadline_days: z.number().int().min(1).max(14),
  auto_complete_days: z.number().int().min(2).max(30),
  offer_expiry_hours: z.number().int().min(1).max(168),
  accepted_offer_valid_hours: z.number().int().min(1).max(168),
  min_offer_percent: z.number().int().min(10).max(99),
  max_counter_rounds: z.number().int().min(0).max(10),
  min_withdrawal_idr: z.number().int().min(10_000),
  withdrawal_admin_fee_idr: z.number().int().min(0),
  max_daily_withdrawal_idr: nullableInteger(1),
  bank_account_cooldown_hours: z.number().int().min(0).max(168),
  dispute_seller_response_hours: z.number().int().min(12).max(168),
  dispute_return_ship_days: z.number().int().min(1).max(14),
  dispute_return_confirm_days: z.number().int().min(1).max(14),
  review_window_days: z.number().int().min(1).max(90),
  sold_product_index_days: z.number().int().min(0).max(365),
  chat_digest_delay_minutes: z.number().int().min(5).max(1440),
});

export type PlatformSettings = z.infer<typeof platformSettingsSchema>;
export type PlatformSettingKey = keyof PlatformSettings;

export const defaultPlatformSettings: PlatformSettings = {
  platform_fee_percent: 5,
  platform_fee_flat_idr: 0,
  platform_fee_max_idr: 50_000,
  payment_expiry_minutes: 30,
  ship_deadline_days: 3,
  auto_complete_days: 7,
  offer_expiry_hours: 24,
  accepted_offer_valid_hours: 24,
  min_offer_percent: 50,
  max_counter_rounds: 3,
  min_withdrawal_idr: 50_000,
  withdrawal_admin_fee_idr: 2_500,
  max_daily_withdrawal_idr: null,
  bank_account_cooldown_hours: 48,
  dispute_seller_response_hours: 48,
  dispute_return_ship_days: 3,
  dispute_return_confirm_days: 3,
  review_window_days: 14,
  sold_product_index_days: 90,
  chat_digest_delay_minutes: 15,
};

export const platformSettingKeys = Object.keys(defaultPlatformSettings) as PlatformSettingKey[];

let cache: PlatformSettings | undefined;

function jsonb(value: unknown): SQL {
  return sql`${JSON.stringify(value)}::jsonb`;
}

export async function loadSettings(executor: DbExecutor = db): Promise<PlatformSettings> {
  const rows = await executor.select().from(platformSettings);
  const merged: Record<string, unknown> = { ...defaultPlatformSettings };
  for (const row of rows) {
    if (row.key in defaultPlatformSettings) merged[row.key] = row.value;
  }
  const parsed = platformSettingsSchema.safeParse(merged);
  cache = parsed.success ? parsed.data : defaultPlatformSettings;
  return cache;
}

export async function getSettings(): Promise<PlatformSettings> {
  return cache ?? loadSettings();
}

export function invalidateSettingsCache(): void {
  cache = undefined;
}

export const settingsPatchSchema = platformSettingsSchema.partial();

export async function updateSettings(
  patch: Partial<PlatformSettings>,
  adminId: string,
  executor: DbExecutor = db,
): Promise<{ before: PlatformSettings; after: PlatformSettings }> {
  const before = await loadSettings(executor);
  const after = platformSettingsSchema.parse({ ...before, ...patch });
  const timestamp = now();
  for (const key of Object.keys(patch) as PlatformSettingKey[]) {
    await executor
      .insert(platformSettings)
      .values({ key, value: jsonb(after[key]), updatedBy: adminId, updatedAt: timestamp })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: { value: jsonb(after[key]), updatedBy: adminId, updatedAt: timestamp },
      });
  }
  cache = after;
  return { before, after };
}

export async function seedDefaultSettings(executor: DbExecutor = db): Promise<void> {
  for (const key of platformSettingKeys) {
    await executor
      .insert(platformSettings)
      .values({ key, value: jsonb(defaultPlatformSettings[key]) })
      .onConflictDoNothing();
  }
  invalidateSettingsCache();
}
