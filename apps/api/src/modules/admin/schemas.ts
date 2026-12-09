import { z } from "@hono/zod-openapi";
import { legalDocumentTypes } from "@preloved/shared";
import { platformSettingsSchema } from "../settings/service";

export const AdminSettingsSchema = platformSettingsSchema.openapi("PlatformSettings");

export const AdminSettingsPatchBodySchema = z
  .object({
    values: platformSettingsSchema.partial().strict(),
    reason: z.string().trim().max(500).optional(),
  })
  .openapi("AdminSettingsPatchBody");

export const AdminLegalDocumentBodySchema = z
  .object({
    type: z.enum(legalDocumentTypes),
    content_md: z.string().trim().min(20, { error: "Isi dokumen minimal 20 karakter." }).max(200_000),
    reason: z.string().trim().max(500).optional(),
  })
  .openapi("AdminLegalDocumentBody");

export const AdminLegalDocumentQuerySchema = z.object({ type: z.enum(legalDocumentTypes).optional() });

export const AuditLogSchema = z
  .object({
    id: z.uuid(),
    admin: z.object({ id: z.uuid(), name: z.string(), email: z.string() }),
    action: z.string(),
    target_type: z.string(),
    target_id: z.string().nullable(),
    before: z.unknown(),
    after: z.unknown(),
    reason: z.string().nullable(),
    ip_address: z.string().nullable(),
    created_at: z.string(),
  })
  .openapi("AuditLog");

export const AuditLogQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  admin_id: z.uuid().optional(),
  action: z.string().trim().max(60).optional(),
  target_type: z.string().trim().max(30).optional(),
  target_id: z.string().trim().max(60).optional(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
});

export const SystemMetricsSchema = z
  .object({
    uptime_seconds: z.number(),
    request_count: z.number(),
    error_rate: z.number(),
    routes: z.array(
      z.object({
        route: z.string(),
        count: z.number(),
        error_rate: z.number(),
        p50_ms: z.number(),
        p95_ms: z.number(),
      }),
    ),
    db_pool_max: z.number().int(),
    failed_jobs: z.number().int().nullable(),
    checks: z.object({ database: z.boolean(), storage: z.boolean(), jobs: z.boolean() }),
    release: z.string().nullable(),
  })
  .openapi("SystemMetrics");
