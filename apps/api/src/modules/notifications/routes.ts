import { createRoute } from "@hono/zod-openapi";
import {
  CursorQuerySchema,
  cookieAuth,
  createRouter,
  cursorEnvelope,
  dataEnvelope,
  errorResponses,
  jsonContent,
  jsonRequestBody,
} from "../../lib/openapi";
import { requireUser } from "../../middleware/auth";
import { MarkReadBodySchema, MarkReadResultSchema, NotificationSchema, UnreadCountSchema } from "./schemas";
import * as service from "./service";

const tags = ["Notifications"];

export const notificationRoutes = createRouter()
  .openapi(
    createRoute({
      method: "get",
      path: "/notifications",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      request: { query: CursorQuerySchema },
      responses: { 200: jsonContent(cursorEnvelope(NotificationSchema), "Notifikasi"), ...errorResponses },
    }),
    async (c) => {
      const { cursor, limit } = c.req.valid("query");
      return c.json(await service.listNotifications(c.var.user.id, cursor, limit), 200);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/notifications/unread-count",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      responses: {
        200: jsonContent(dataEnvelope(UnreadCountSchema), "Jumlah notifikasi belum dibaca"),
        ...errorResponses,
      },
    }),
    async (c) => c.json({ data: await service.unreadCount(c.var.user.id) }, 200),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/notifications/read",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      request: jsonRequestBody(MarkReadBodySchema),
      responses: {
        200: jsonContent(dataEnvelope(MarkReadResultSchema), "Notifikasi ditandai dibaca"),
        ...errorResponses,
      },
    }),
    async (c) => c.json({ data: await service.markRead(c.var.user.id, c.req.valid("json")) }, 200),
  );
