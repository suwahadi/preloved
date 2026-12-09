import { z } from "@hono/zod-openapi";
import { reportReasons, reportStatuses, reportTargetTypes } from "@preloved/shared";

export const CreateReportBodySchema = z
  .object({
    target_type: z.enum(reportTargetTypes),
    target_id: z.uuid(),
    reason: z.enum(reportReasons),
    note: z.string().trim().max(1000, { error: "Catatan maksimal 1.000 karakter." }).optional(),
  })
  .openapi("CreateReport");

export const ReportReceiptSchema = z
  .object({ id: z.uuid(), status: z.enum(reportStatuses), created_at: z.string() })
  .openapi("ReportReceipt");

export const AdminReportSchema = z
  .object({
    id: z.uuid(),
    target_type: z.enum(reportTargetTypes),
    target_id: z.uuid(),
    reason: z.enum(reportReasons),
    note: z.string().nullable(),
    status: z.enum(reportStatuses),
    reporter: z.object({ id: z.uuid(), name: z.string(), email: z.string() }),
    target_label: z.string().nullable(),
    handled_by: z.uuid().nullable(),
    handled_at: z.string().nullable(),
    action_note: z.string().nullable(),
    created_at: z.string(),
  })
  .openapi("AdminReport");

export const AdminReportDetailSchema = AdminReportSchema.extend({
  context: z.record(z.string(), z.unknown()),
}).openapi("AdminReportDetail");

export const AdminReportQuerySchema = z.object({
  status: z.enum(reportStatuses).optional(),
  target_type: z.enum(reportTargetTypes).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const ResolveReportBodySchema = z
  .object({
    status: z.enum(["actioned", "dismissed"]),
    note: z
      .string()
      .trim()
      .min(3, { error: "Catatan minimal 3 karakter." })
      .max(1000, { error: "Catatan maksimal 1.000 karakter." }),
  })
  .openapi("ResolveReport");

export type CreateReportBody = z.infer<typeof CreateReportBodySchema>;
export type ReportReceipt = z.infer<typeof ReportReceiptSchema>;
export type AdminReport = z.infer<typeof AdminReportSchema>;
export type AdminReportDetail = z.infer<typeof AdminReportDetailSchema>;
export type AdminReportQuery = z.infer<typeof AdminReportQuerySchema>;
export type ResolveReportBody = z.infer<typeof ResolveReportBodySchema>;
