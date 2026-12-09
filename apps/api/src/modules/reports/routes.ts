import { createRoute } from "@hono/zod-openapi";
import {
  cookieAuth,
  createRouter,
  dataEnvelope,
  errorResponses,
  jsonContent,
  jsonRequestBody,
  offsetEnvelope,
  UuidParamSchema,
} from "../../lib/openapi";
import { requireAdmin, requireVerified } from "../../middleware/auth";
import { auditContext } from "../admin/audit";
import {
  AdminReportDetailSchema,
  AdminReportQuerySchema,
  AdminReportSchema,
  CreateReportBodySchema,
  ReportReceiptSchema,
  ResolveReportBodySchema,
} from "./schemas";
import * as service from "./service";

export const reportRoutes = createRouter()
  .openapi(
    createRoute({
      method: "post",
      path: "/reports",
      tags: ["Reports"],
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: jsonRequestBody(CreateReportBodySchema),
      responses: {
        201: jsonContent(dataEnvelope(ReportReceiptSchema), "Laporan diterima"),
        ...errorResponses,
      },
    }),
    async (c) => c.json({ data: await service.createReport(c.var.user, c.req.valid("json")) }, 201),
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/admin/reports",
      tags: ["Admin"],
      security: cookieAuth,
      middleware: requireAdmin,
      request: { query: AdminReportQuerySchema },
      responses: {
        200: jsonContent(offsetEnvelope(AdminReportSchema), "Antrean laporan"),
        ...errorResponses,
      },
    }),
    async (c) => c.json(await service.listReports(c.req.valid("query")), 200),
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/admin/reports/{id}",
      tags: ["Admin"],
      security: cookieAuth,
      middleware: requireAdmin,
      request: { params: UuidParamSchema },
      responses: {
        200: jsonContent(dataEnvelope(AdminReportDetailSchema), "Detail laporan"),
        ...errorResponses,
      },
    }),
    async (c) => c.json({ data: await service.getReport(auditContext(c), c.req.valid("param").id) }, 200),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/admin/reports/{id}/resolve",
      tags: ["Admin"],
      security: cookieAuth,
      middleware: requireAdmin,
      request: { params: UuidParamSchema, ...jsonRequestBody(ResolveReportBodySchema) },
      responses: {
        200: jsonContent(dataEnvelope(AdminReportDetailSchema), "Laporan diselesaikan"),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(
        {
          data: await service.resolveReport(auditContext(c), c.req.valid("param").id, c.req.valid("json")),
        },
        200,
      ),
  );
