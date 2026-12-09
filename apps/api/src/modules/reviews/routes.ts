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
import { OrderNumberParamSchema } from "../orders/schemas";
import {
  AdminReviewSchema,
  AdminReviewsQuerySchema,
  HideReviewBodySchema,
  ReviewBodySchema,
  ReviewSchema,
} from "./schemas";
import * as service from "./service";

const AdminReviewEnvelope = dataEnvelope(AdminReviewSchema);

export const reviewRoutes = createRouter()
  .openapi(
    createRoute({
      method: "post",
      path: "/orders/{orderNumber}/review",
      tags: ["Reviews"],
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: OrderNumberParamSchema, ...jsonRequestBody(ReviewBodySchema) },
      responses: { 201: jsonContent(dataEnvelope(ReviewSchema), "Ulasan dibuat"), ...errorResponses },
    }),
    async (c) =>
      c.json(
        {
          data: await service.createReview(c.var.user, c.req.valid("param").orderNumber, c.req.valid("json")),
        },
        201,
      ),
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/admin/reviews",
      tags: ["Admin"],
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: { query: AdminReviewsQuerySchema },
      responses: { 200: jsonContent(offsetEnvelope(AdminReviewSchema), "Daftar ulasan"), ...errorResponses },
    }),
    async (c) => c.json(await service.listAdminReviews(c.req.valid("query")), 200),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/admin/reviews/{id}/hide",
      tags: ["Admin"],
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: { params: UuidParamSchema, ...jsonRequestBody(HideReviewBodySchema) },
      responses: { 200: jsonContent(AdminReviewEnvelope, "Ulasan disembunyikan"), ...errorResponses },
    }),
    async (c) =>
      c.json(
        {
          data: await service.setReviewVisibility(
            auditContext(c),
            c.req.valid("param").id,
            true,
            c.req.valid("json").reason,
          ),
        },
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/admin/reviews/{id}/unhide",
      tags: ["Admin"],
      security: cookieAuth,
      middleware: [requireAdmin] as const,
      request: { params: UuidParamSchema, ...jsonRequestBody(HideReviewBodySchema) },
      responses: { 200: jsonContent(AdminReviewEnvelope, "Ulasan ditampilkan lagi"), ...errorResponses },
    }),
    async (c) =>
      c.json(
        {
          data: await service.setReviewVisibility(
            auditContext(c),
            c.req.valid("param").id,
            false,
            c.req.valid("json").reason,
          ),
        },
        200,
      ),
  );
