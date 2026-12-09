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
  OkSchema,
  offsetEnvelope,
  UuidParamSchema,
  uploadErrorResponses,
} from "../../lib/openapi";
import { requireUser, requireVerified } from "../../middleware/auth";
import { readUploadFiles } from "../media/service";
import {
  ImageOrderBodySchema,
  ImageParamsSchema,
  MyProductsQuerySchema,
  OwnerProductSchema,
  ProductBodySchema,
  ProductCardSchema,
  ProductDetailSchema,
  ProductPatchBodySchema,
  SlugParamSchema,
} from "./schemas";
import * as service from "./service";

const tags = ["Products"];
const DetailEnvelope = dataEnvelope(ProductDetailSchema);

function ownerAction<P extends string>(path: P, description: string) {
  return createRoute({
    method: "post",
    path,
    tags,
    security: cookieAuth,
    middleware: [requireVerified] as const,
    request: { params: UuidParamSchema },
    responses: { 200: jsonContent(DetailEnvelope, description), ...errorResponses },
  });
}

async function singleUpload(c: Parameters<typeof readUploadFiles>[0]): Promise<Uint8Array> {
  const [file] = await readUploadFiles(c, 1);
  if (!file) throw new Error("upload missing");
  return file;
}

export const productRoutes = createRouter()
  .openapi(
    createRoute({
      method: "get",
      path: "/products/{slug}",
      tags,
      request: { params: SlugParamSchema },
      responses: { 200: jsonContent(DetailEnvelope, "Detail produk"), ...errorResponses },
    }),
    async (c) => {
      const viewer = c.var.user;
      const detail = await service.getProductBySlug(c.req.valid("param").slug, viewer);
      if (!viewer) setPublicCache(c);
      return c.json({ data: detail }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/products/{id}/related",
      tags,
      request: { params: UuidParamSchema },
      responses: {
        200: jsonContent(dataEnvelope(z.array(ProductCardSchema)), "Produk serupa"),
        ...errorResponses,
      },
    }),
    async (c) => {
      const viewer = c.var.user;
      const data = await service.relatedProducts(c.req.valid("param").id, viewer);
      if (!viewer) setPublicCache(c);
      return c.json({ data }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/products/{id}/views",
      tags,
      request: { params: UuidParamSchema },
      responses: {
        200: jsonContent(dataEnvelope(z.object({ counted: z.boolean() })), "View dicatat"),
        ...errorResponses,
      },
    }),
    async (c) => {
      const counted = await service.recordView(
        c.req.valid("param").id,
        c.var.user,
        c.req.header("user-agent"),
        c.var.clientIp,
      );
      return c.json({ data: { counted } }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/users/me/products",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      request: { query: MyProductsQuerySchema },
      responses: {
        200: jsonContent(offsetEnvelope(OwnerProductSchema), "Listing milik sendiri"),
        ...errorResponses,
      },
    }),
    async (c) => c.json(await service.listMyProducts(c.var.user.id, c.req.valid("query")), 200),
  )
  .openapi(
    createRoute({
      method: "get",
      path: "/users/me/products/{id}",
      tags,
      security: cookieAuth,
      middleware: [requireUser] as const,
      request: { params: UuidParamSchema },
      responses: { 200: jsonContent(DetailEnvelope, "Detail listing milik sendiri"), ...errorResponses },
    }),
    async (c) => c.json({ data: await service.getProductForOwner(c.var.user, c.req.valid("param").id) }, 200),
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/products",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: jsonRequestBody(ProductBodySchema),
      responses: { 201: jsonContent(DetailEnvelope, "Draft dibuat"), ...errorResponses },
    }),
    async (c) => c.json({ data: await service.createProduct(c.var.user, c.req.valid("json")) }, 201),
  )
  .openapi(
    createRoute({
      method: "patch",
      path: "/products/{id}",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: UuidParamSchema, ...jsonRequestBody(ProductPatchBodySchema) },
      responses: { 200: jsonContent(DetailEnvelope, "Produk diperbarui"), ...errorResponses },
    }),
    async (c) =>
      c.json(
        { data: await service.updateProduct(c.var.user, c.req.valid("param").id, c.req.valid("json")) },
        200,
      ),
  )
  .openapi(ownerAction("/products/{id}/publish", "Produk dipublish"), async (c) =>
    c.json({ data: await service.publishProduct(c.var.user, c.req.valid("param").id) }, 200),
  )
  .openapi(ownerAction("/products/{id}/archive", "Produk diarsipkan"), async (c) =>
    c.json({ data: await service.archiveProduct(c.var.user, c.req.valid("param").id) }, 200),
  )
  .openapi(ownerAction("/products/{id}/unarchive", "Produk kembali ke draft"), async (c) =>
    c.json({ data: await service.unarchiveProduct(c.var.user, c.req.valid("param").id) }, 200),
  )
  .openapi(
    createRoute({
      method: "delete",
      path: "/products/{id}",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: UuidParamSchema },
      responses: { 200: jsonContent(OkSchema, "Produk dihapus permanen"), ...errorResponses },
    }),
    async (c) => {
      await service.deleteProduct(c.var.user, c.req.valid("param").id);
      return c.json({ data: { ok: true as const } }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "post",
      path: "/products/{id}/images",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: UuidParamSchema, ...multipartRequestBody },
      responses: {
        201: jsonContent(DetailEnvelope, "Foto ditambahkan"),
        ...errorResponses,
        ...uploadErrorResponses,
      },
    }),
    async (c) => {
      const file = await singleUpload(c);
      return c.json({ data: await service.addImage(c.var.user, c.req.valid("param").id, file) }, 201);
    },
  )
  .openapi(
    createRoute({
      method: "patch",
      path: "/products/{id}/images/order",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: UuidParamSchema, ...jsonRequestBody(ImageOrderBodySchema) },
      responses: { 200: jsonContent(DetailEnvelope, "Urutan foto disimpan"), ...errorResponses },
    }),
    async (c) =>
      c.json(
        {
          data: await service.reorderImages(
            c.var.user,
            c.req.valid("param").id,
            c.req.valid("json").image_ids,
          ),
        },
        200,
      ),
  )
  .openapi(
    createRoute({
      method: "put",
      path: "/products/{id}/images/{imageId}",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: ImageParamsSchema, ...multipartRequestBody },
      responses: {
        200: jsonContent(DetailEnvelope, "Foto diganti"),
        ...errorResponses,
        ...uploadErrorResponses,
      },
    }),
    async (c) => {
      const file = await singleUpload(c);
      const { id, imageId } = c.req.valid("param");
      return c.json({ data: await service.replaceImage(c.var.user, id, imageId, file) }, 200);
    },
  )
  .openapi(
    createRoute({
      method: "delete",
      path: "/products/{id}/images/{imageId}",
      tags,
      security: cookieAuth,
      middleware: [requireVerified] as const,
      request: { params: ImageParamsSchema },
      responses: { 200: jsonContent(DetailEnvelope, "Foto dihapus"), ...errorResponses },
    }),
    async (c) => {
      const { id, imageId } = c.req.valid("param");
      return c.json({ data: await service.deleteImage(c.var.user, id, imageId) }, 200);
    },
  );
