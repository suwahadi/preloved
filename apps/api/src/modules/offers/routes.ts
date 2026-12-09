import { createRoute } from "@hono/zod-openapi";
import {
  cookieAuth,
  createRouter,
  dataEnvelope,
  errorResponses,
  jsonContent,
  jsonRequestBody,
  UuidParamSchema,
} from "../../lib/openapi";
import { requireVerified } from "../../middleware/auth";
import {
  CreateOfferBodySchema,
  OfferResultSchema,
  ProductIdParamSchema,
  RespondOfferBodySchema,
} from "./schemas";
import * as service from "./service";

const tags = ["Offers"];

export const offerRoutes = createRouter()
  .openapi(
    createRoute({
      method: "post",
      path: "/products/{id}/offers",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: ProductIdParamSchema, ...jsonRequestBody(CreateOfferBodySchema) },
      responses: {
        201: jsonContent(dataEnvelope(OfferResultSchema), "Tawaran dibuat"),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(
        {
          data: await service.createOffer(c.var.user, c.req.valid("param").id, c.req.valid("json").amount),
        },
        201,
      ),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/offers/{id}/respond",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: UuidParamSchema, ...jsonRequestBody(RespondOfferBodySchema) },
      responses: {
        200: jsonContent(dataEnvelope(OfferResultSchema), "Tawaran dijawab"),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json(
        { data: await service.respondOffer(c.var.user, c.req.valid("param").id, c.req.valid("json")) },
        200,
      ),
  );
