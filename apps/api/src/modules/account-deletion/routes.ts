import { createRoute } from "@hono/zod-openapi";
import { clearSessionCookie } from "../../lib/cookies";
import {
  cookieAuth,
  createRouter,
  dataEnvelope,
  errorResponses,
  jsonContent,
  jsonRequestBody,
  OkSchema,
} from "../../lib/openapi";
import { requireUser } from "../../middleware/auth";
import { DeleteAccountBodySchema, DeletionCheckSchema } from "./schemas";
import * as service from "./service";

const tags = ["Users"];

export const accountDeletionRoutes = createRouter()
  .openapi(
    createRoute({
      method: "get",
      path: "/users/me/delete",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      responses: {
        200: jsonContent(dataEnvelope(DeletionCheckSchema), "Syarat hapus akun"),
        ...errorResponses,
      },
    }),
    async (c) => c.json({ data: await service.checkDeletion(c.var.user.id) }, 200),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/users/me/delete",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      request: jsonRequestBody(DeleteAccountBodySchema),
      responses: { 200: jsonContent(OkSchema, "Akun dihapus dan dianonimkan"), ...errorResponses },
    }),
    async (c) => {
      await service.deleteAccount(
        {
          userId: c.var.user.id,
          sessionId: c.var.session.id,
          ipAddress: c.var.clientIp,
          userAgent: c.req.header("user-agent") ?? null,
        },
        c.req.valid("json"),
      );
      clearSessionCookie(c);
      return c.json({ data: { ok: true as const } }, 200);
    },
  );
