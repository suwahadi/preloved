import { createRoute, z } from "@hono/zod-openapi";
import {
  cookieAuth,
  createRouter,
  dataEnvelope,
  errorResponses,
  jsonContent,
  offsetEnvelope,
  offsetMeta,
} from "../../lib/openapi";
import { requireAdmin } from "../../middleware/auth";
import { LegalDocumentSchema, toLegalDocument } from "../legal/routes";
import { auditContext } from "./audit";
import {
  AdminLegalDocumentBodySchema,
  AdminLegalDocumentQuerySchema,
  AdminSettingsPatchBodySchema,
  AdminSettingsSchema,
  AuditLogQuerySchema,
  AuditLogSchema,
  SystemMetricsSchema,
} from "./schemas";
import * as adminService from "./service";

const tags = ["Admin"];
const SettingsEnvelope = dataEnvelope(AdminSettingsSchema);

function jsonBody<T extends z.ZodType>(schema: T) {
  return { body: { content: { "application/json": { schema } }, required: true } };
}

export const adminRoutes = createRouter()
  .openapi(
    createRoute({
      method: "get",
      path: "/admin/settings",
      tags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      responses: { 200: jsonContent(SettingsEnvelope, "Platform settings"), ...errorResponses },
    }),
    async (c) => c.json({ data: await adminService.getPlatformSettings() }, 200),
  )
  .openapi(
    createRoute({
      method: "patch",
      path: "/admin/settings",
      tags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: jsonBody(AdminSettingsPatchBodySchema),
      responses: { 200: jsonContent(SettingsEnvelope, "Settings diperbarui"), ...errorResponses },
    }),
    async (c) => {
      const body = c.req.valid("json");
      const data = await adminService.patchPlatformSettings(auditContext(c), body.values, body.reason);
      return c.json({ data }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/admin/legal-documents",
      tags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: { query: AdminLegalDocumentQuerySchema },
      responses: {
        200: jsonContent(z.object({ data: z.array(LegalDocumentSchema) }), "Semua versi dokumen legal"),
        ...errorResponses,
      },
    }),
    async (c) => {
      const rows = await adminService.getLegalDocuments(c.req.valid("query").type);
      return c.json({ data: rows.map(toLegalDocument) }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/admin/legal-documents",
      tags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: jsonBody(AdminLegalDocumentBodySchema),
      responses: {
        201: jsonContent(dataEnvelope(LegalDocumentSchema), "Versi baru dipublish"),
        ...errorResponses,
      },
    }),
    async (c) => {
      const document = await adminService.publishLegalDocument(auditContext(c), c.req.valid("json"));
      return c.json({ data: toLegalDocument(document) }, 201);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/admin/audit-logs",
      tags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: { query: AuditLogQuerySchema },
      responses: { 200: jsonContent(offsetEnvelope(AuditLogSchema), "Audit log admin"), ...errorResponses },
    }),
    async (c) => {
      const query = c.req.valid("query");
      const { items, total } = await adminService.getAuditLogs(query);
      return c.json({ data: items, meta: offsetMeta(query.page, query.limit, total) }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/admin/system",
      tags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      responses: {
        200: jsonContent(dataEnvelope(SystemMetricsSchema), "Metrik teknis dasar"),
        ...errorResponses,
      },
    }),
    async (c) => c.json({ data: await adminService.getSystemMetrics() }, 200),
  );
