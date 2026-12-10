import { createRoute, z } from "@hono/zod-openapi";
import { setPublicCache } from "../../lib/cache";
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
  AdminHeroSlideSchema,
  HeroSlideCreateBodySchema,
  HeroSlidePatchBodySchema,
  HeroSlideSchema,
} from "./schemas";
import * as service from "./service";

function adminRoute<P extends string, M extends "get" | "post" | "put" | "patch" | "delete">(
  method: M,
  path: P,
) {
  return { method, path, tags: ["Admin"], security: cookieAuth, middleware: requireAdmin };
}

function adminSlide(description: string) {
  return { 200: jsonContent(dataEnvelope(AdminHeroSlideSchema), description), ...errorResponses };
}

function createdSlide(description: string) {
  return { 201: jsonContent(dataEnvelope(AdminHeroSlideSchema), description), ...errorResponses };
}

export const heroSlideRoutes = createRouter()
  .openapi(
    createRoute({
      method: "get",
      path: "/hero-slides",
      tags: ["Catalog"],
      responses: {
        200: jsonContent(z.object({ data: z.array(HeroSlideSchema) }), "Slide hero aktif"),
        ...errorResponses,
      },
    }),
    async (c) => {
      setPublicCache(c);
      return c.json({ data: await service.listPublicSlides() }, 200);
    },
  )
  .openapi(
    createRoute({
      ...adminRoute("get", "/admin/hero-slides"),
      responses: {
        200: jsonContent(z.object({ data: z.array(AdminHeroSlideSchema) }), "Semua slide hero"),
        ...errorResponses,
      },
    }),
    async (c) => c.json({ data: await service.listSlides() }, 200),
  )
  .openapi(
    createRoute({
      ...adminRoute("post", "/admin/hero-slides"),
      request: jsonRequestBody(HeroSlideCreateBodySchema),
      responses: createdSlide("Slide hero dibuat"),
    }),
    async (c) => c.json({ data: await service.createSlide(auditContext(c), c.req.valid("json")) }, 201),
  )
  .openapi(
    createRoute({
      ...adminRoute("patch", "/admin/hero-slides/{id}"),
      request: { params: UuidParamSchema, ...jsonRequestBody(HeroSlidePatchBodySchema) },
      responses: adminSlide("Slide hero diperbarui"),
    }),
    async (c) =>
      c.json(
        {
          data: await service.updateSlide(auditContext(c), c.req.valid("param").id, c.req.valid("json")),
        },
        200,
      ),
  )
  .openapi(
    createRoute({
      ...adminRoute("delete", "/admin/hero-slides/{id}"),
      request: { params: UuidParamSchema },
      responses: { 204: { description: "Dihapus" }, ...errorResponses },
    }),
    async (c) => {
      await service.deleteSlide(auditContext(c), c.req.valid("param").id);
      return c.body(null, 204);
    },
  )
  .openapi(
    createRoute({
      ...adminRoute("put", "/admin/hero-slides/{id}/image"),
      request: { params: UuidParamSchema, ...multipartRequestBody },
      responses: { ...adminSlide("Gambar slide hero diperbarui"), ...uploadErrorResponses },
    }),
    async (c) => {
      const [file] = await readUploadFiles(c, 1);
      if (!file) throw new Error("upload missing");
      return c.json(
        { data: await service.setSlideImage(auditContext(c), c.req.valid("param").id, file) },
        200,
      );
    },
  );
