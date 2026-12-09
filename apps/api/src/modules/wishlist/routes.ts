import { createRoute } from "@hono/zod-openapi";
import {
  CursorQuerySchema,
  cookieAuth,
  createRouter,
  cursorEnvelope,
  dataEnvelope,
  errorResponses,
  jsonContent,
  offsetEnvelope,
  PaginationQuerySchema,
} from "../../lib/openapi";
import { requireUser } from "../../middleware/auth";
import { ProductCardSchema } from "../products/schemas";
import { FavoriteStateSchema, FollowedSellerSchema, ProductIdParamSchema } from "./schemas";
import * as service from "./service";

const tags = ["Wishlist"];

export const wishlistRoutes = createRouter()
  .openapi(
    createRoute({
      method: "get",
      path: "/users/me/favorites",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      request: { query: PaginationQuerySchema },
      responses: { 200: jsonContent(offsetEnvelope(ProductCardSchema), "Wishlist"), ...errorResponses },
    }),
    async (c) => {
      const { page, limit } = c.req.valid("query");
      return c.json(await service.listFavorites(c.var.user.id, page, limit), 200);
    },
  )
  .openapi(
    createRoute({
      method: "put",
      path: "/users/me/favorites/{productId}",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      request: { params: ProductIdParamSchema },
      responses: {
        200: jsonContent(dataEnvelope(FavoriteStateSchema), "Ditambahkan ke wishlist"),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json({ data: await service.addFavorite(c.var.user.id, c.req.valid("param").productId) }, 200),
  )
  .openapi(
    createRoute({
      method: "delete",
      path: "/users/me/favorites/{productId}",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      request: { params: ProductIdParamSchema },
      responses: {
        200: jsonContent(dataEnvelope(FavoriteStateSchema), "Dihapus dari wishlist"),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json({ data: await service.removeFavorite(c.var.user.id, c.req.valid("param").productId) }, 200),
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/users/me/following",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      request: { query: PaginationQuerySchema },
      responses: {
        200: jsonContent(offsetEnvelope(FollowedSellerSchema), "Seller yang di-follow"),
        ...errorResponses,
      },
    }),
    async (c) => {
      const { page, limit } = c.req.valid("query");
      return c.json(await service.listFollowing(c.var.user.id, page, limit), 200);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/users/me/feed",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      request: { query: CursorQuerySchema },
      responses: {
        200: jsonContent(cursorEnvelope(ProductCardSchema), "Listing terbaru dari seller yang di-follow"),
        ...errorResponses,
      },
    }),
    async (c) => {
      const { cursor, limit } = c.req.valid("query");
      return c.json(await service.followingFeed(c.var.user.id, cursor, limit), 200);
    },
  );
