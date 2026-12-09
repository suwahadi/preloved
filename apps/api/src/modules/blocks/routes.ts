import { createRoute, z } from "@hono/zod-openapi";
import { cookieAuth, createRouter, dataEnvelope, errorResponses, jsonContent } from "../../lib/openapi";
import { requireUser } from "../../middleware/auth";
import { BlockedUserSchema, BlockStateSchema, UserIdParamSchema } from "./schemas";
import * as service from "./service";

const tags = ["Blocks"];

export const blockRoutes = createRouter()
  .openapi(
    createRoute({
      method: "get",
      path: "/users/me/blocks",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      responses: {
        200: jsonContent(dataEnvelope(z.array(BlockedUserSchema)), "Daftar user yang diblokir"),
        ...errorResponses,
      },
    }),
    async (c) => c.json({ data: await service.listBlocked(c.var.user.id) }, 200),
  )
  .openapi(
    createRoute({
      method: "put",
      path: "/users/me/blocks/{userId}",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      request: { params: UserIdParamSchema },
      responses: { 200: jsonContent(dataEnvelope(BlockStateSchema), "User diblokir"), ...errorResponses },
    }),
    async (c) => c.json({ data: await service.blockUser(c.var.user.id, c.req.valid("param").userId) }, 200),
  )
  .openapi(
    createRoute({
      method: "delete",
      path: "/users/me/blocks/{userId}",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      request: { params: UserIdParamSchema },
      responses: {
        200: jsonContent(dataEnvelope(BlockStateSchema), "Blokir dibuka"),
        ...errorResponses,
      },
    }),
    async (c) => c.json({ data: await service.unblockUser(c.var.user.id, c.req.valid("param").userId) }, 200),
  );
