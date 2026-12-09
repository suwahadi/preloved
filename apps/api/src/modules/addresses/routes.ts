import { createRoute, z } from "@hono/zod-openapi";
import {
  cookieAuth,
  createRouter,
  dataEnvelope,
  errorResponses,
  jsonContent,
  jsonRequestBody,
  OkSchema,
  UuidParamSchema,
} from "../../lib/openapi";
import { requireUser } from "../../middleware/auth";
import { AddressBodySchema, AddressPatchBodySchema, AddressSchema } from "./schemas";
import * as service from "./service";

const tags = ["Addresses"];
const AddressEnvelope = dataEnvelope(AddressSchema);

export const addressRoutes = createRouter()
  .openapi(
    createRoute({
      method: "get",
      path: "/users/me/addresses",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      responses: {
        200: jsonContent(dataEnvelope(z.array(AddressSchema)), "Daftar alamat"),
        ...errorResponses,
      },
    }),
    async (c) => c.json({ data: await service.listAddresses(c.var.user.id) }, 200),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/users/me/addresses",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      request: jsonRequestBody(AddressBodySchema),
      responses: { 201: jsonContent(AddressEnvelope, "Alamat dibuat"), ...errorResponses },
    }),
    async (c) => c.json({ data: await service.createAddress(c.var.user.id, c.req.valid("json")) }, 201),
  )
  .openapi(
    createRoute({
      method: "patch",
      path: "/users/me/addresses/{id}",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      request: { params: UuidParamSchema, ...jsonRequestBody(AddressPatchBodySchema) },
      responses: { 200: jsonContent(AddressEnvelope, "Alamat diperbarui"), ...errorResponses },
    }),
    async (c) =>
      c.json(
        { data: await service.updateAddress(c.var.user.id, c.req.valid("param").id, c.req.valid("json")) },
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "delete",
      path: "/users/me/addresses/{id}",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      request: { params: UuidParamSchema },
      responses: { 200: jsonContent(OkSchema, "Alamat dihapus"), ...errorResponses },
    }),
    async (c) => {
      await service.deleteAddress(c.var.user.id, c.req.valid("param").id);
      return c.json({ data: { ok: true as const } }, 200);
    },
  );
