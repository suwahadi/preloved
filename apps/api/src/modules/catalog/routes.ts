import { createRoute, z } from "@hono/zod-openapi";
import { PUBLIC_LONG_CACHE, setPublicCache } from "../../lib/cache";
import { createRouter, errorResponses, jsonContent } from "../../lib/openapi";
import {
  BrandQuerySchema,
  BrandSchema,
  CategoryNodeSchema,
  CitySchema,
  ColorSchema,
  ProvinceParamSchema,
  ProvinceSchema,
  SizeQuerySchema,
  SizeSchema,
  StyleSchema,
} from "./schemas";
import * as catalogService from "./service";

const tags = ["Catalog"];

function listOf<T extends z.ZodType>(schema: T, description: string) {
  return jsonContent(z.object({ data: z.array(schema) }), description);
}

export const catalogRoutes = createRouter()
  .openapi(
    createRoute({
      method: "get",
      path: "/categories",
      tags,
      responses: { 200: listOf(CategoryNodeSchema, "Tree kategori aktif"), ...errorResponses },
    }),
    async (c) => {
      setPublicCache(c);
      return c.json({ data: await catalogService.getCategoryTree() }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/brands",
      tags,
      request: { query: BrandQuerySchema },
      responses: { 200: listOf(BrandSchema, "Brand aktif"), ...errorResponses },
    }),
    async (c) => {
      const { q, limit } = c.req.valid("query");
      setPublicCache(c);
      return c.json({ data: await catalogService.searchBrands(q, limit) }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/styles",
      tags,
      responses: { 200: listOf(StyleSchema, "Style aktif"), ...errorResponses },
    }),
    async (c) => {
      setPublicCache(c);
      return c.json({ data: await catalogService.listStyles() }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/sizes",
      tags,
      request: { query: SizeQuerySchema },
      responses: { 200: listOf(SizeSchema, "Ukuran"), ...errorResponses },
    }),
    async (c) => {
      setPublicCache(c);
      return c.json({ data: await catalogService.listSizes(c.req.valid("query").group) }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/colors",
      tags,
      responses: { 200: listOf(ColorSchema, "Warna"), ...errorResponses },
    }),
    async (c) => {
      setPublicCache(c);
      return c.json({ data: await catalogService.listColors() }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/locations/provinces",
      tags,
      responses: { 200: listOf(ProvinceSchema, "Provinsi"), ...errorResponses },
    }),
    async (c) => {
      setPublicCache(c, PUBLIC_LONG_CACHE);
      return c.json({ data: await catalogService.listProvinces() }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/locations/provinces/{code}/cities",
      tags,
      request: { params: ProvinceParamSchema },
      responses: { 200: listOf(CitySchema, "Kota/kabupaten"), ...errorResponses },
    }),
    async (c) => {
      const data = await catalogService.listCities(c.req.valid("param").code);
      setPublicCache(c, PUBLIC_LONG_CACHE);
      return c.json({ data }, 200);
    },
  );
