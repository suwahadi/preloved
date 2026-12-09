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
import { requireAdmin } from "../../middleware/auth";
import { auditContext } from "../admin/audit";
import { OptionalReasonBodySchema } from "../wallet/schemas";
import {
  AdminUserDetailSchema,
  AdminUserSummarySchema,
  AdminUsersQuerySchema,
  SuspendBodySchema,
} from "./schemas";
import * as service from "./service";

const tags = ["Admin"];
const DetailEnvelope = dataEnvelope(AdminUserDetailSchema);

export const adminUserRoutes = createRouter()
  .openapi(
    createRoute({
      method: "get",
      path: "/admin/users",
      tags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: { query: AdminUsersQuerySchema },
      responses: {
        200: jsonContent(offsetEnvelope(AdminUserSummarySchema), "Daftar user"),
        ...errorResponses,
      },
    }),
    async (c) => c.json(await service.listUsers(c.req.valid("query")), 200),
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/admin/users/{id}",
      tags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: { params: UuidParamSchema },
      responses: { 200: jsonContent(DetailEnvelope, "Detail user"), ...errorResponses },
    }),
    async (c) => c.json({ data: await service.getUser(c.req.valid("param").id) }, 200),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/admin/users/{id}/suspend",
      tags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: { params: UuidParamSchema, ...jsonRequestBody(SuspendBodySchema) },
      responses: { 200: jsonContent(DetailEnvelope, "User dibekukan"), ...errorResponses },
    }),
    async (c) =>
      c.json(
        {
          data: await service.suspendUser(
            auditContext(c),
            c.req.valid("param").id,
            c.req.valid("json").reason,
          ),
        },
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/admin/users/{id}/unsuspend",
      tags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: { params: UuidParamSchema, ...jsonRequestBody(OptionalReasonBodySchema) },
      responses: { 200: jsonContent(DetailEnvelope, "User diaktifkan kembali"), ...errorResponses },
    }),
    async (c) =>
      c.json(
        {
          data: await service.unsuspendUser(
            auditContext(c),
            c.req.valid("param").id,
            c.req.valid("json").reason ?? null,
          ),
        },
        200,
      ),
  );
