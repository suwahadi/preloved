import { createRoute } from "@hono/zod-openapi";
import { setPublicCache } from "../../lib/cache";
import {
  cookieAuth,
  createRouter,
  dataEnvelope,
  errorResponses,
  jsonContent,
  offsetEnvelope,
  PaginationQuerySchema,
} from "../../lib/openapi";
import { requireVerified } from "../../middleware/auth";
import { SearchResponseSchema } from "../search/schemas";
import {
  FollowStateSchema,
  SellerProductsQuerySchema,
  SellerProfileSchema,
  SellerReviewSchema,
  UsernameParamSchema,
} from "./schemas";
import * as service from "./service";

const tags = ["Sellers"];

export const sellerRoutes = createRouter()
  .openapi(
    createRoute({
      method: "get",
      path: "/sellers/{username}",
      tags,
      request: { params: UsernameParamSchema },
      responses: {
        200: jsonContent(dataEnvelope(SellerProfileSchema), "Profil publik seller"),
        ...errorResponses,
      },
    }),
    async (c) => {
      const viewer = c.var.user;
      const data = await service.getSellerProfile(c.req.valid("param").username, viewer);
      if (!viewer) setPublicCache(c);
      return c.json({ data }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/sellers/{username}/products",
      tags,
      request: { params: UsernameParamSchema, query: SellerProductsQuerySchema },
      responses: { 200: jsonContent(SearchResponseSchema, "Listing publik seller"), ...errorResponses },
    }),
    async (c) => {
      const viewer = c.var.user;
      const result = await service.sellerProducts(
        c.req.valid("param").username,
        c.req.valid("query"),
        viewer,
      );
      if (!viewer) setPublicCache(c);
      return c.json(result, 200);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/sellers/{username}/reviews",
      tags,
      request: { params: UsernameParamSchema, query: PaginationQuerySchema },
      responses: { 200: jsonContent(offsetEnvelope(SellerReviewSchema), "Review seller"), ...errorResponses },
    }),
    async (c) => {
      const { page, limit } = c.req.valid("query");
      setPublicCache(c);
      return c.json(await service.sellerReviews(c.req.valid("param").username, page, limit), 200);
    },
  )
  .openapi(
    createRoute({
      method: "put",
      path: "/sellers/{username}/follow",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: UsernameParamSchema },
      responses: { 200: jsonContent(dataEnvelope(FollowStateSchema), "Follow seller"), ...errorResponses },
    }),
    async (c) => c.json({ data: await service.followSeller(c.req.valid("param").username, c.var.user) }, 200),
  )
  .openapi(
    createRoute({
      method: "delete",
      path: "/sellers/{username}/follow",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: UsernameParamSchema },
      responses: { 200: jsonContent(dataEnvelope(FollowStateSchema), "Unfollow seller"), ...errorResponses },
    }),
    async (c) =>
      c.json({ data: await service.unfollowSeller(c.req.valid("param").username, c.var.user) }, 200),
  );
