import { createRoute } from "@hono/zod-openapi";
import { setPublicCache } from "../../lib/cache";
import {
  cookieAuth,
  createRouter,
  dataEnvelope,
  errorResponses,
  jsonContent,
  jsonRequestBody,
  multipartRequestBody,
  uploadErrorResponses,
} from "../../lib/openapi";
import { requireAdmin } from "../../middleware/auth";
import { auditContext } from "../admin/audit";
import { readUploadFiles } from "../media/service";
import { SiteContactPatchBodySchema, SiteInfoSchema } from "./schemas";
import * as service from "./service";

const SiteEnvelope = dataEnvelope(SiteInfoSchema);

function adminRoute<P extends string, M extends "get" | "put" | "patch" | "delete">(method: M, path: P) {
  return { method, path, tags: ["Admin"], security: cookieAuth, middleware: requireAdmin };
}

function siteResponse(description: string) {
  return { 200: jsonContent(SiteEnvelope, description), ...errorResponses };
}

export const siteRoutes = createRouter()
  .openapi(
    createRoute({
      method: "get",
      path: "/site",
      tags: ["Catalog"],
      responses: siteResponse("Kontak support dan gambar sambutan"),
    }),
    async (c) => {
      setPublicCache(c);
      return c.json({ data: await service.getSiteInfo() }, 200);
    },
  )
  .openapi(
    createRoute({ ...adminRoute("get", "/admin/site"), responses: siteResponse("Kontak dan gambar situs") }),
    async (c) => c.json({ data: await service.getSiteInfo() }, 200),
  )
  .openapi(
    createRoute({
      ...adminRoute("patch", "/admin/site/contact"),
      request: jsonRequestBody(SiteContactPatchBodySchema),
      responses: siteResponse("Kontak support diperbarui"),
    }),
    async (c) => c.json({ data: await service.updateContact(auditContext(c), c.req.valid("json")) }, 200),
  )
  .openapi(
    createRoute({
      ...adminRoute("put", "/admin/site/welcome-image"),
      request: multipartRequestBody,
      responses: { ...siteResponse("Gambar sambutan diperbarui"), ...uploadErrorResponses },
    }),
    async (c) => {
      const [file] = await readUploadFiles(c, 1);
      if (!file) throw new Error("upload missing");
      return c.json({ data: await service.setWelcomeImage(auditContext(c), file) }, 200);
    },
  )
  .openapi(
    createRoute({
      ...adminRoute("delete", "/admin/site/welcome-image"),
      responses: siteResponse("Gambar sambutan dihapus"),
    }),
    async (c) => c.json({ data: await service.removeWelcomeImage(auditContext(c)) }, 200),
  );
