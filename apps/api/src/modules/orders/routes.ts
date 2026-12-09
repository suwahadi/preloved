import { createRoute, z } from "@hono/zod-openapi";
import {
  cookieAuth,
  createRouter,
  dataEnvelope,
  ErrorSchema,
  errorResponses,
  IdempotencyHeaderSchema,
  jsonContent,
  jsonRequestBody,
  offsetEnvelope,
} from "../../lib/openapi";
import { requireAdmin, requireConsent, requireVerified } from "../../middleware/auth";
import * as admin from "./admin";
import { handleMidtransNotification } from "./payments";
import {
  AdminOrderDetailSchema,
  AdminOrderSummarySchema,
  AdminOrdersQuerySchema,
  CancelOrderBodySchema,
  CheckoutBodySchema,
  CheckoutPreviewQuerySchema,
  CheckoutPreviewSchema,
  CheckoutResultSchema,
  InvoiceSchema,
  OrderDetailSchema,
  OrderNumberParamSchema,
  OrderSummarySchema,
  OrdersQuerySchema,
  ShipOrderBodySchema,
  TrackingBodySchema,
  WebhookResultSchema,
} from "./schemas";
import * as service from "./service";

const tags = ["Orders"];
const adminTags = ["Admin"];
const orderResponse = {
  200: jsonContent(dataEnvelope(OrderDetailSchema), "Detail pesanan"),
  ...errorResponses,
};

export const orderRoutes = createRouter()
  .openapi(
    createRoute({
      method: "get",
      path: "/admin/orders",
      tags: adminTags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: { query: AdminOrdersQuerySchema },
      responses: {
        200: jsonContent(offsetEnvelope(AdminOrderSummarySchema), "Pencarian pesanan"),
        ...errorResponses,
      },
    }),
    async (c) => c.json(await admin.listAdminOrders(c.req.valid("query")), 200),
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/admin/orders/{orderNumber}",
      tags: adminTags,
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: { params: OrderNumberParamSchema },
      responses: {
        200: jsonContent(dataEnvelope(AdminOrderDetailSchema), "Detail pesanan untuk admin"),
        ...errorResponses,
      },
    }),
    async (c) => c.json({ data: await admin.getAdminOrder(c.req.valid("param").orderNumber) }, 200),
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/orders/checkout-preview",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { query: CheckoutPreviewQuerySchema },
      responses: {
        200: jsonContent(dataEnvelope(CheckoutPreviewSchema), "Ringkasan checkout"),
        ...errorResponses,
      },
    }),
    async (c) => {
      const query = c.req.valid("query");
      return c.json(
        { data: await service.checkoutPreview(c.var.user, query.product_id, query.offer_id) },
        200,
      );
    },
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/orders/checkout",
      tags,
      security: cookieAuth,
      middleware: [requireVerified, requireConsent] as const,
      request: { headers: IdempotencyHeaderSchema, ...jsonRequestBody(CheckoutBodySchema) },
      responses: {
        200: jsonContent(dataEnvelope(CheckoutResultSchema), "Pesanan yang sudah ada untuk kunci ini"),
        201: jsonContent(dataEnvelope(CheckoutResultSchema), "Pesanan dibuat"),
        ...errorResponses,
      },
    }),
    async (c) => {
      const outcome = await service.checkout(
        c.var.user,
        c.req.valid("json"),
        c.req.valid("header")["idempotency-key"],
      );
      return outcome.status === 201
        ? c.json({ data: outcome.result }, 201)
        : c.json({ data: outcome.result }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/orders",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { query: OrdersQuerySchema },
      responses: {
        200: jsonContent(offsetEnvelope(OrderSummarySchema), "Daftar pesanan"),
        ...errorResponses,
      },
    }),
    async (c) => c.json(await service.listOrders(c.var.user.id, c.req.valid("query")), 200),
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/orders/{orderNumber}",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: OrderNumberParamSchema },
      responses: orderResponse,
    }),
    async (c) =>
      c.json({ data: await service.getOrder(c.var.user.id, c.req.valid("param").orderNumber) }, 200),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/orders/{orderNumber}/sync-payment",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: OrderNumberParamSchema },
      responses: orderResponse,
    }),
    async (c) =>
      c.json({ data: await service.syncPayment(c.var.user.id, c.req.valid("param").orderNumber) }, 200),
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/orders/{orderNumber}/invoice",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: OrderNumberParamSchema },
      responses: {
        200: jsonContent(dataEnvelope(InvoiceSchema), "Invoice pesanan"),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json({ data: await service.getInvoice(c.var.user.id, c.req.valid("param").orderNumber) }, 200),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/orders/{orderNumber}/cancel",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: OrderNumberParamSchema, ...jsonRequestBody(CancelOrderBodySchema) },
      responses: orderResponse,
    }),
    async (c) =>
      c.json(
        {
          data: await service.cancelOrder(c.var.user, c.req.valid("param").orderNumber, c.req.valid("json")),
        },
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/orders/{orderNumber}/ship",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: OrderNumberParamSchema, ...jsonRequestBody(ShipOrderBodySchema) },
      responses: orderResponse,
    }),
    async (c) =>
      c.json(
        { data: await service.shipOrder(c.var.user, c.req.valid("param").orderNumber, c.req.valid("json")) },
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "patch",
      path: "/orders/{orderNumber}/tracking",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: OrderNumberParamSchema, ...jsonRequestBody(TrackingBodySchema) },
      responses: orderResponse,
    }),
    async (c) =>
      c.json(
        {
          data: await service.editTracking(
            c.var.user,
            c.req.valid("param").orderNumber,
            c.req.valid("json").tracking_number,
          ),
        },
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/orders/{orderNumber}/confirm",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: OrderNumberParamSchema },
      responses: orderResponse,
    }),
    async (c) =>
      c.json({ data: await service.confirmReceived(c.var.user, c.req.valid("param").orderNumber) }, 200),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/webhooks/midtrans",
      tags: ["Webhooks"],
      responses: {
        200: jsonContent(dataEnvelope(WebhookResultSchema), "Notifikasi diterima"),
        401: jsonContent(ErrorSchema, "Signature tidak valid"),
        500: jsonContent(dataEnvelope(WebhookResultSchema), "Gagal memproses, Midtrans akan mengulang"),
      },
    }),
    async (c) => {
      let payload: unknown;
      try {
        payload = await c.req.json();
      } catch {
        payload = null;
      }
      const parsed = z.record(z.string(), z.unknown()).safeParse(payload);
      const outcome = await handleMidtransNotification(parsed.success ? parsed.data : {});
      if (outcome.status === 401) {
        return c.json(
          {
            error: {
              code: "WEBHOOK_SIGNATURE_INVALID",
              message: "Signature tidak valid.",
              request_id: c.var.requestId,
            },
          },
          401,
        );
      }
      return c.json({ data: { received: outcome.status === 200, result: outcome.result } }, outcome.status);
    },
  );
