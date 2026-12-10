import { createRoute, z } from "@hono/zod-openapi";
import {
  cookieAuth,
  createRouter,
  dataEnvelope,
  errorResponses,
  jsonContent,
  jsonRequestBody,
  multipartRequestBody,
  UuidParamSchema,
  uploadErrorResponses,
} from "../../lib/openapi";
import { requireAdmin } from "../../middleware/auth";
import { auditContext } from "../admin/audit";
import { readUploadFiles } from "../media/service";
import {
  AdminCategorySchema,
  AdminColorSchema,
  AdminSizeSchema,
  AdminStyleSchema,
  CategoryCreateBodySchema,
  CategoryPatchBodySchema,
  ColorCreateBodySchema,
  ColorPatchBodySchema,
  DeleteQuerySchema,
  SizeCreateBodySchema,
  SizePatchBodySchema,
  StyleCreateBodySchema,
  StylePatchBodySchema,
} from "./schemas";
import * as service from "./service";

const tags = ["Admin"];
const deleted = { 204: { description: "Dihapus" }, ...errorResponses };
const deleteRequest = { params: UuidParamSchema, query: DeleteQuerySchema };

function adminRoute<P extends string, M extends "get" | "post" | "put" | "patch" | "delete">(
  method: M,
  path: P,
) {
  return { method, path, tags, security: cookieAuth, middleware: requireAdmin };
}

function list<T extends z.ZodType>(schema: T, description: string) {
  return { 200: jsonContent(z.object({ data: z.array(schema) }), description), ...errorResponses };
}

function single<T extends z.ZodType>(schema: T, description: string) {
  return { 200: jsonContent(dataEnvelope(schema), description), ...errorResponses };
}

function created<T extends z.ZodType>(schema: T, description: string) {
  return { 201: jsonContent(dataEnvelope(schema), description), ...errorResponses };
}

export const masterDataRoutes = createRouter()
  .openapi(
    createRoute({
      ...adminRoute("get", "/admin/categories"),
      responses: list(AdminCategorySchema, "Kategori"),
    }),
    async (c) => c.json({ data: await service.listCategories() }, 200),
  )
  .openapi(
    createRoute({
      ...adminRoute("post", "/admin/categories"),
      request: jsonRequestBody(CategoryCreateBodySchema),
      responses: created(AdminCategorySchema, "Kategori dibuat"),
    }),
    async (c) => c.json({ data: await service.createCategory(auditContext(c), c.req.valid("json")) }, 201),
  )
  .openapi(
    createRoute({
      ...adminRoute("patch", "/admin/categories/{id}"),
      request: { params: UuidParamSchema, ...jsonRequestBody(CategoryPatchBodySchema) },
      responses: single(AdminCategorySchema, "Kategori diperbarui"),
    }),
    async (c) =>
      c.json(
        {
          data: await service.updateCategory(auditContext(c), c.req.valid("param").id, c.req.valid("json")),
        },
        200,
      ),
  )
  .openapi(
    createRoute({
      ...adminRoute("delete", "/admin/categories/{id}"),
      request: deleteRequest,
      responses: deleted,
    }),
    async (c) => {
      await service.deleteCategory(
        auditContext(c),
        c.req.valid("param").id,
        c.req.valid("query").reason ?? null,
      );
      return c.body(null, 204);
    },
  )
  .openapi(
    createRoute({
      ...adminRoute("put", "/admin/categories/{id}/image"),
      request: { params: UuidParamSchema, ...multipartRequestBody },
      responses: {
        ...single(AdminCategorySchema, "Thumbnail kategori diperbarui"),
        ...uploadErrorResponses,
      },
    }),
    async (c) => {
      const [file] = await readUploadFiles(c, 1);
      if (!file) throw new Error("upload missing");
      return c.json(
        { data: await service.setCategoryImage(auditContext(c), c.req.valid("param").id, file) },
        200,
      );
    },
  )
  .openapi(
    createRoute({
      ...adminRoute("delete", "/admin/categories/{id}/image"),
      request: { params: UuidParamSchema },
      responses: single(AdminCategorySchema, "Thumbnail kategori dihapus"),
    }),
    async (c) =>
      c.json({ data: await service.removeCategoryImage(auditContext(c), c.req.valid("param").id) }, 200),
  )
  .openapi(
    createRoute({ ...adminRoute("get", "/admin/styles"), responses: list(AdminStyleSchema, "Style") }),
    async (c) => c.json({ data: await service.listStyles() }, 200),
  )
  .openapi(
    createRoute({
      ...adminRoute("post", "/admin/styles"),
      request: jsonRequestBody(StyleCreateBodySchema),
      responses: created(AdminStyleSchema, "Style dibuat"),
    }),
    async (c) => c.json({ data: await service.createStyle(auditContext(c), c.req.valid("json")) }, 201),
  )
  .openapi(
    createRoute({
      ...adminRoute("patch", "/admin/styles/{id}"),
      request: { params: UuidParamSchema, ...jsonRequestBody(StylePatchBodySchema) },
      responses: single(AdminStyleSchema, "Style diperbarui"),
    }),
    async (c) =>
      c.json(
        { data: await service.updateStyle(auditContext(c), c.req.valid("param").id, c.req.valid("json")) },
        200,
      ),
  )
  .openapi(
    createRoute({
      ...adminRoute("delete", "/admin/styles/{id}"),
      request: deleteRequest,
      responses: deleted,
    }),
    async (c) => {
      await service.deleteStyle(
        auditContext(c),
        c.req.valid("param").id,
        c.req.valid("query").reason ?? null,
      );
      return c.body(null, 204);
    },
  )
  .openapi(
    createRoute({ ...adminRoute("get", "/admin/sizes"), responses: list(AdminSizeSchema, "Ukuran") }),
    async (c) => c.json({ data: await service.listSizes() }, 200),
  )
  .openapi(
    createRoute({
      ...adminRoute("post", "/admin/sizes"),
      request: jsonRequestBody(SizeCreateBodySchema),
      responses: created(AdminSizeSchema, "Ukuran dibuat"),
    }),
    async (c) => c.json({ data: await service.createSize(auditContext(c), c.req.valid("json")) }, 201),
  )
  .openapi(
    createRoute({
      ...adminRoute("patch", "/admin/sizes/{id}"),
      request: { params: UuidParamSchema, ...jsonRequestBody(SizePatchBodySchema) },
      responses: single(AdminSizeSchema, "Ukuran diperbarui"),
    }),
    async (c) =>
      c.json(
        { data: await service.updateSize(auditContext(c), c.req.valid("param").id, c.req.valid("json")) },
        200,
      ),
  )
  .openapi(
    createRoute({ ...adminRoute("delete", "/admin/sizes/{id}"), request: deleteRequest, responses: deleted }),
    async (c) => {
      await service.deleteSize(auditContext(c), c.req.valid("param").id, c.req.valid("query").reason ?? null);
      return c.body(null, 204);
    },
  )
  .openapi(
    createRoute({ ...adminRoute("get", "/admin/colors"), responses: list(AdminColorSchema, "Warna") }),
    async (c) => c.json({ data: await service.listColors() }, 200),
  )
  .openapi(
    createRoute({
      ...adminRoute("post", "/admin/colors"),
      request: jsonRequestBody(ColorCreateBodySchema),
      responses: created(AdminColorSchema, "Warna dibuat"),
    }),
    async (c) => c.json({ data: await service.createColor(auditContext(c), c.req.valid("json")) }, 201),
  )
  .openapi(
    createRoute({
      ...adminRoute("patch", "/admin/colors/{id}"),
      request: { params: UuidParamSchema, ...jsonRequestBody(ColorPatchBodySchema) },
      responses: single(AdminColorSchema, "Warna diperbarui"),
    }),
    async (c) =>
      c.json(
        { data: await service.updateColor(auditContext(c), c.req.valid("param").id, c.req.valid("json")) },
        200,
      ),
  )
  .openapi(
    createRoute({
      ...adminRoute("delete", "/admin/colors/{id}"),
      request: deleteRequest,
      responses: deleted,
    }),
    async (c) => {
      await service.deleteColor(
        auditContext(c),
        c.req.valid("param").id,
        c.req.valid("query").reason ?? null,
      );
      return c.body(null, 204);
    },
  );
