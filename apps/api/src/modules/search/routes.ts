import { createRoute } from "@hono/zod-openapi";
import { PUBLIC_LONG_CACHE, setPublicCache } from "../../lib/cache";
import { createRouter, errorResponses, jsonContent } from "../../lib/openapi";
import {
  FiltersResponseSchema,
  SearchQuerySchema,
  SearchResponseSchema,
  SitemapParamsSchema,
  SitemapQuerySchema,
  SitemapResponseSchema,
} from "./schemas";
import * as service from "./service";

const tags = ["Search"];

export const searchRoutes = createRouter()
  .openapi(
    createRoute({
      method: "get",
      path: "/search",
      tags,
      request: { query: SearchQuerySchema },
      responses: { 200: jsonContent(SearchResponseSchema, "Hasil pencarian"), ...errorResponses },
    }),
    async (c) => {
      const viewer = c.var.user;
      const result = await service.search(c.req.valid("query"), viewer?.id ?? null);
      if (!viewer) setPublicCache(c);
      return c.json(result, 200);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/filters",
      tags,
      request: { query: SearchQuerySchema },
      responses: {
        200: jsonContent(FiltersResponseSchema, "Metadata filter dan jumlah per opsi"),
        ...errorResponses,
      },
    }),
    async (c) => {
      setPublicCache(c);
      return c.json({ data: await service.filterFacets(c.req.valid("query")) }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/seo/sitemap/{type}",
      tags,
      request: { params: SitemapParamsSchema, query: SitemapQuerySchema },
      responses: { 200: jsonContent(SitemapResponseSchema, "Data sitemap"), ...errorResponses },
    }),
    async (c) => {
      setPublicCache(c, PUBLIC_LONG_CACHE);
      return c.json(await service.sitemap(c.req.valid("param").type, c.req.valid("query").page), 200);
    },
  );
