import { createRoute, z } from "@hono/zod-openapi";
import { legalDocumentTypes, toWibIso } from "@preloved/shared";
import { setPublicCache } from "../../lib/cache";
import { createRouter, dataEnvelope, errorResponses, jsonContent } from "../../lib/openapi";
import { getActiveDocumentOrThrow } from "./service";

export const LegalDocumentSchema = z
  .object({
    id: z.uuid(),
    type: z.enum(legalDocumentTypes),
    version: z.number().int(),
    content_md: z.string(),
    published_at: z.string(),
  })
  .openapi("LegalDocument");

export function toLegalDocument(row: {
  id: string;
  type: (typeof legalDocumentTypes)[number];
  version: number;
  contentMd: string;
  publishedAt: Date;
}): z.infer<typeof LegalDocumentSchema> {
  return {
    id: row.id,
    type: row.type,
    version: row.version,
    content_md: row.contentMd,
    published_at: toWibIso(row.publishedAt),
  };
}

export const legalRoutes = createRouter().openapi(
  createRoute({
    method: "get",
    path: "/legal/{type}",
    tags: ["Legal"],
    request: { params: z.object({ type: z.enum(legalDocumentTypes) }) },
    responses: {
      200: jsonContent(dataEnvelope(LegalDocumentSchema), "Dokumen legal versi aktif"),
      ...errorResponses,
    },
  }),
  async (c) => {
    const document = await getActiveDocumentOrThrow(c.req.valid("param").type);
    setPublicCache(c);
    return c.json({ data: toLegalDocument(document) }, 200);
  },
);
