import { createRoute } from "@hono/zod-openapi";
import type { Context } from "hono";
import {
  cookieAuth,
  createRouter,
  dataEnvelope,
  errorResponses,
  jsonContent,
  jsonRequestBody,
  offsetEnvelope,
  UuidParamSchema,
  uploadErrorResponses,
} from "../../lib/openapi";
import { requireAdmin, requireVerified } from "../../middleware/auth";
import { auditContext } from "../admin/audit";
import { readMultipartForm } from "../media/service";
import { OrderNumberParamSchema } from "../orders/schemas";
import * as admin from "./admin";
import {
  AdminDisputeDetailSchema,
  AdminDisputeSummarySchema,
  AdminDisputesQuerySchema,
  DisputeDetailSchema,
  DisputeMessageFormSchema,
  OpenDisputeFormSchema,
  ResolveDisputeBodySchema,
  ReturnShipmentBodySchema,
} from "./schemas";
import * as service from "./service";

const tags = ["Disputes"];
const adminTags = ["Admin"];
const DisputeEnvelope = dataEnvelope(DisputeDetailSchema);

function formBody<T extends typeof OpenDisputeFormSchema | typeof DisputeMessageFormSchema>(schema: T) {
  return { body: { content: { "multipart/form-data": { schema } }, required: true } };
}

async function readForm(c: Context) {
  return readMultipartForm(c, { maxFiles: service.maxDisputeImages(), minFiles: 0 });
}

export const disputeRoutes = createRouter()
  .openapi(
    createRoute({
      method: "post",
      path: "/orders/{orderNumber}/dispute",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: OrderNumberParamSchema, ...formBody(OpenDisputeFormSchema) },
      responses: {
        201: jsonContent(DisputeEnvelope, "Sengketa dibuka"),
        ...errorResponses,
        ...uploadErrorResponses,
      },
    }),
    async (c) => {
      const fields = c.req.valid("form");
      const { files } = await readForm(c);
      const data = await service.openDispute(
        c.var.user,
        c.req.valid("param").orderNumber,
        { reason: fields.reason, description: fields.description },
        files,
      );
      return c.json({ data }, 201);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/disputes/{id}",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: UuidParamSchema },
      responses: { 200: jsonContent(DisputeEnvelope, "Detail sengketa"), ...errorResponses },
    }),
    async (c) => c.json({ data: await service.getDispute(c.var.user, c.req.valid("param").id) }, 200),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/disputes/{id}/messages",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: UuidParamSchema, ...formBody(DisputeMessageFormSchema) },
      responses: {
        201: jsonContent(DisputeEnvelope, "Pesan terkirim"),
        ...errorResponses,
        ...uploadErrorResponses,
      },
    }),
    async (c) => {
      const fields = c.req.valid("form");
      const { files } = await readForm(c);
      const data = await service.postMessage(c.var.user, c.req.valid("param").id, fields.body ?? "", files, {
        asAdmin: false,
      });
      return c.json({ data }, 201);
    },
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/disputes/{id}/withdraw",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: UuidParamSchema },
      responses: { 200: jsonContent(DisputeEnvelope, "Sengketa ditarik"), ...errorResponses },
    }),
    async (c) => c.json({ data: await service.withdrawDispute(c.var.user, c.req.valid("param").id) }, 200),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/disputes/{id}/return-shipment",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: UuidParamSchema, ...jsonRequestBody(ReturnShipmentBodySchema) },
      responses: { 200: jsonContent(DisputeEnvelope, "Resi retur disimpan"), ...errorResponses },
    }),
    async (c) =>
      c.json(
        {
          data: await service.submitReturnShipment(c.var.user, c.req.valid("param").id, c.req.valid("json")),
        },
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/disputes/{id}/return-received",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: UuidParamSchema },
      responses: { 200: jsonContent(DisputeEnvelope, "Retur diterima"), ...errorResponses },
    }),
    async (c) =>
      c.json({ data: await service.confirmReturnReceived(c.var.user, c.req.valid("param").id) }, 200),
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/admin/disputes",
      tags: adminTags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: { query: AdminDisputesQuerySchema },
      responses: {
        200: jsonContent(offsetEnvelope(AdminDisputeSummarySchema), "Antrean sengketa"),
        ...errorResponses,
      },
    }),
    async (c) => c.json(await admin.listAdminDisputes(c.req.valid("query")), 200),
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/admin/disputes/{id}",
      tags: adminTags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: { params: UuidParamSchema },
      responses: {
        200: jsonContent(dataEnvelope(AdminDisputeDetailSchema), "Detail sengketa admin"),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(
        { data: await admin.getAdminDispute(c.var.user, auditContext(c), c.req.valid("param").id) },
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/admin/disputes/{id}/messages",
      tags: adminTags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: { params: UuidParamSchema, ...formBody(DisputeMessageFormSchema) },
      responses: {
        201: jsonContent(DisputeEnvelope, "Pesan admin terkirim"),
        ...errorResponses,
        ...uploadErrorResponses,
      },
    }),
    async (c) => {
      const fields = c.req.valid("form");
      const { files } = await readForm(c);
      const data = await admin.postAdminMessage(
        c.var.user,
        auditContext(c),
        c.req.valid("param").id,
        fields.body ?? "",
        files,
      );
      return c.json({ data }, 201);
    },
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/admin/disputes/{id}/resolve",
      tags: adminTags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: { params: UuidParamSchema, ...jsonRequestBody(ResolveDisputeBodySchema) },
      responses: { 200: jsonContent(DisputeEnvelope, "Sengketa diputuskan"), ...errorResponses },
    }),
    async (c) =>
      c.json(
        {
          data: await admin.resolveDispute(
            c.var.user,
            auditContext(c),
            c.req.valid("param").id,
            c.req.valid("json"),
          ),
        },
        200,
      ),
  );
