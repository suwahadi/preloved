import { createRoute, z } from "@hono/zod-openapi";
import {
  cookieAuth,
  createRouter,
  dataEnvelope,
  errorResponses,
  jsonContent,
  jsonRequestBody,
  multipartRequestBody,
  OkSchema,
  offsetEnvelope,
  UuidParamSchema,
  uploadErrorResponses,
} from "../../lib/openapi";
import { requireAdmin } from "../../middleware/auth";
import { auditContext } from "../admin/audit";
import { readUploadFiles } from "../media/service";
import {
  AdminBrandQuerySchema,
  AdminBrandSchema,
  AdminProductQuerySchema,
  AdminProductSchema,
  BrandMergeBodySchema,
  KeywordBodySchema,
  KeywordPatchBodySchema,
  KeywordSchema,
  ReasonBodySchema,
  RequiredReasonBodySchema,
} from "./schemas";
import * as service from "./service";

const tags = ["Admin"];
const ok = { data: { ok: true as const } };

function adminRoute<P extends string, M extends "get" | "post" | "put" | "patch" | "delete">(
  method: M,
  path: P,
) {
  return { method, path, tags, security: cookieAuth, middleware: requireAdmin };
}

export const moderationRoutes = createRouter()
  .openapi(
    createRoute({
      ...adminRoute("get", "/admin/products"),
      request: { query: AdminProductQuerySchema },
      responses: {
        200: jsonContent(offsetEnvelope(AdminProductSchema), "Produk untuk moderasi"),
        ...errorResponses,
      },
    }),
    async (c) => c.json(await service.listProducts(c.req.valid("query")), 200),
  )
  .openapi(
    createRoute({
      ...adminRoute("post", "/admin/products/{id}/approve"),
      request: { params: UuidParamSchema, ...jsonRequestBody(ReasonBodySchema) },
      responses: { 200: jsonContent(OkSchema, "Produk disetujui"), ...errorResponses },
    }),
    async (c) => {
      await service.approveProduct(auditContext(c), c.req.valid("param").id, c.req.valid("json").reason);
      return c.json(ok, 200);
    },
  )
  .openapi(
    createRoute({
      ...adminRoute("post", "/admin/products/{id}/reject"),
      request: { params: UuidParamSchema, ...jsonRequestBody(RequiredReasonBodySchema) },
      responses: { 200: jsonContent(OkSchema, "Produk ditolak atau di-takedown"), ...errorResponses },
    }),
    async (c) => {
      await service.rejectProduct(auditContext(c), c.req.valid("param").id, c.req.valid("json").reason);
      return c.json(ok, 200);
    },
  )
  .openapi(
    createRoute({
      ...adminRoute("get", "/admin/brands"),
      request: { query: AdminBrandQuerySchema },
      responses: { 200: jsonContent(offsetEnvelope(AdminBrandSchema), "Daftar brand"), ...errorResponses },
    }),
    async (c) => c.json(await service.listBrands(c.req.valid("query")), 200),
  )
  .openapi(
    createRoute({
      ...adminRoute("post", "/admin/brands/{id}/approve"),
      request: { params: UuidParamSchema, ...jsonRequestBody(ReasonBodySchema) },
      responses: { 200: jsonContent(OkSchema, "Brand disetujui"), ...errorResponses },
    }),
    async (c) => {
      await service.approveBrand(auditContext(c), c.req.valid("param").id, c.req.valid("json").reason);
      return c.json(ok, 200);
    },
  )
  .openapi(
    createRoute({
      ...adminRoute("post", "/admin/brands/{id}/merge"),
      request: { params: UuidParamSchema, ...jsonRequestBody(BrandMergeBodySchema) },
      responses: {
        200: jsonContent(dataEnvelope(z.object({ products_moved: z.number().int() })), "Brand digabung"),
        ...errorResponses,
      },
    }),
    async (c) => {
      const body = c.req.valid("json");
      const moved = await service.mergeBrand(
        auditContext(c),
        c.req.valid("param").id,
        body.target_id,
        body.reason,
      );
      return c.json({ data: { products_moved: moved } }, 200);
    },
  )
  .openapi(
    createRoute({
      ...adminRoute("put", "/admin/brands/{id}/logo"),
      request: { params: UuidParamSchema, ...multipartRequestBody },
      responses: {
        200: jsonContent(dataEnvelope(AdminBrandSchema), "Logo brand diperbarui"),
        ...errorResponses,
        ...uploadErrorResponses,
      },
    }),
    async (c) => {
      const [file] = await readUploadFiles(c, 1);
      if (!file) throw new Error("upload missing");
      return c.json(
        { data: await service.setBrandLogo(auditContext(c), c.req.valid("param").id, file) },
        200,
      );
    },
  )
  .openapi(
    createRoute({
      ...adminRoute("delete", "/admin/brands/{id}/logo"),
      request: { params: UuidParamSchema },
      responses: {
        200: jsonContent(dataEnvelope(AdminBrandSchema), "Logo brand dihapus"),
        ...errorResponses,
      },
    }),
    async (c) =>
      c.json({ data: await service.removeBrandLogo(auditContext(c), c.req.valid("param").id) }, 200),
  )
  .openapi(
    createRoute({
      ...adminRoute("get", "/admin/blocked-keywords"),
      responses: {
        200: jsonContent(dataEnvelope(z.array(KeywordSchema)), "Blocklist kata"),
        ...errorResponses,
      },
    }),
    async (c) => c.json({ data: await service.listKeywords() }, 200),
  )
  .openapi(
    createRoute({
      ...adminRoute("post", "/admin/blocked-keywords"),
      request: jsonRequestBody(KeywordBodySchema),
      responses: { 201: jsonContent(dataEnvelope(KeywordSchema), "Kata ditambahkan"), ...errorResponses },
    }),
    async (c) =>
      c.json({ data: await service.createKeyword(auditContext(c), c.req.valid("json").keyword) }, 201),
  )
  .openapi(
    createRoute({
      ...adminRoute("patch", "/admin/blocked-keywords/{id}"),
      request: { params: UuidParamSchema, ...jsonRequestBody(KeywordPatchBodySchema) },
      responses: { 200: jsonContent(dataEnvelope(KeywordSchema), "Kata diperbarui"), ...errorResponses },
    }),
    async (c) =>
      c.json(
        {
          data: await service.updateKeyword(
            auditContext(c),
            c.req.valid("param").id,
            c.req.valid("json").is_active,
          ),
        },
        200,
      ),
  )
  .openapi(
    createRoute({
      ...adminRoute("delete", "/admin/blocked-keywords/{id}"),
      request: { params: UuidParamSchema },
      responses: { 200: jsonContent(OkSchema, "Kata dihapus"), ...errorResponses },
    }),
    async (c) => {
      await service.deleteKeyword(auditContext(c), c.req.valid("param").id);
      return c.json(ok, 200);
    },
  );
