import { createRoute, z } from "@hono/zod-openapi";
import { cookieAuth, createRouter, dataEnvelope, errorResponses, jsonContent } from "../../lib/openapi";
import { requireAdmin } from "../../middleware/auth";
import { auditContext } from "../admin/audit";
import { exportCsv } from "./exports";
import { DashboardQuerySchema, DashboardSchema, ExportParamSchema, ExportQuerySchema } from "./schemas";
import { getDashboard } from "./service";

const tags = ["Admin"];

export const insightRoutes = createRouter()
  .openapi(
    createRoute({
      method: "get",
      path: "/admin/dashboard",
      tags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: { query: DashboardQuerySchema },
      responses: { 200: jsonContent(dataEnvelope(DashboardSchema), "Metrik dashboard"), ...errorResponses },
    }),
    async (c) => {
      c.header("Cache-Control", "private, no-store");
      return c.json({ data: await getDashboard(c.req.valid("query").period) }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/admin/exports/{type}",
      tags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: { params: ExportParamSchema, query: ExportQuerySchema },
      responses: {
        200: { description: "File CSV (streaming)", content: { "text/csv": { schema: z.string() } } },
        ...errorResponses,
      },
    }),
    async (c) => {
      const { filename, stream } = await exportCsv(
        auditContext(c),
        c.req.valid("param").type,
        c.req.valid("query"),
      );
      return new Response(stream, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    },
  );
