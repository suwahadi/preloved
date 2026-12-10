import { createRoute } from "@hono/zod-openapi";
import { getEnv } from "../../config/env";
import {
  CursorQuerySchema,
  cookieAuth,
  createRouter,
  cursorEnvelope,
  dataEnvelope,
  errorResponses,
  jsonContent,
  jsonRequestBody,
  multipartRequestBody,
  offsetEnvelope,
  UuidParamSchema,
  uploadErrorResponses,
} from "../../lib/openapi";
import { requireVerified } from "../../middleware/auth";
import { readUploadFiles } from "../media/service";
import {
  ConversationDetailSchema,
  ConversationSummarySchema,
  CreateConversationBodySchema,
  InboxQuerySchema,
  MessageSchema,
  OrderConversationBodySchema,
  ReadStateSchema,
  SendTextBodySchema,
  UnreadConversationsSchema,
} from "./schemas";
import * as service from "./service";

const tags = ["Chat"];

export const chatRoutes = createRouter()
  .openapi(
    createRoute({
      method: "get",
      path: "/conversations",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { query: InboxQuerySchema },
      responses: {
        200: jsonContent(offsetEnvelope(ConversationSummarySchema), "Inbox"),
        ...errorResponses,
      },
    }),
    async (c) => c.json(await service.listInbox(c.var.user.id, c.req.valid("query")), 200),
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/conversations/unread-count",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      responses: {
        200: jsonContent(dataEnvelope(UnreadConversationsSchema), "Jumlah percakapan belum dibaca"),
        ...errorResponses,
      },
    }),
    async (c) => c.json({ data: await service.unreadConversations(c.var.user.id) }, 200),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/conversations",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: jsonRequestBody(CreateConversationBodySchema),
      responses: {
        200: jsonContent(dataEnvelope(ConversationDetailSchema), "Percakapan baru atau yang sudah ada"),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json({ data: await service.createConversation(c.var.user, c.req.valid("json").product_id) }, 200),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/conversations/from-order",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: jsonRequestBody(OrderConversationBodySchema),
      responses: {
        200: jsonContent(dataEnvelope(ConversationDetailSchema), "Percakapan pembeli dan penjual pesanan"),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(
        { data: await service.openOrderConversation(c.var.user, c.req.valid("json").order_number) },
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/conversations/{id}",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: UuidParamSchema },
      responses: {
        200: jsonContent(dataEnvelope(ConversationDetailSchema), "Detail percakapan"),
        ...errorResponses,
      },
    }),
    async (c) => c.json({ data: await service.getDetail(c.var.user.id, c.req.valid("param").id) }, 200),
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/conversations/{id}/messages",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: UuidParamSchema, query: CursorQuerySchema },
      responses: {
        200: jsonContent(cursorEnvelope(MessageSchema), "Pesan, terbaru lebih dulu"),
        ...errorResponses,
      },
    }),
    async (c) => {
      const { cursor, limit } = c.req.valid("query");
      return c.json(await service.listMessages(c.var.user.id, c.req.valid("param").id, cursor, limit), 200);
    },
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/conversations/{id}/messages",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: UuidParamSchema, ...jsonRequestBody(SendTextBodySchema) },
      responses: { 201: jsonContent(dataEnvelope(MessageSchema), "Pesan terkirim"), ...errorResponses },
    }),
    async (c) =>
      c.json(
        { data: await service.sendText(c.var.user, c.req.valid("param").id, c.req.valid("json").body) },
        201,
      ),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/conversations/{id}/messages/images",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: UuidParamSchema, ...multipartRequestBody },
      responses: {
        201: jsonContent(dataEnvelope(MessageSchema), "Foto terkirim"),
        ...errorResponses,
        ...uploadErrorResponses,
      },
    }),
    async (c) => {
      const files = await readUploadFiles(c, getEnv().CHAT_MAX_IMAGES);
      return c.json({ data: await service.sendImages(c.var.user, c.req.valid("param").id, files) }, 201);
    },
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/conversations/{id}/read",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: UuidParamSchema },
      responses: { 200: jsonContent(dataEnvelope(ReadStateSchema), "Ditandai dibaca"), ...errorResponses },
    }),
    async (c) => c.json({ data: await service.markRead(c.var.user.id, c.req.valid("param").id) }, 200),
  );
