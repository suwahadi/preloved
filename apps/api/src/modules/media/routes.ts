import { createRoute, z } from "@hono/zod-openapi";
import { mediaVariants } from "@preloved/shared";
import { cookieAuth, createRouter, errorResponses } from "../../lib/openapi";
import { requireUser } from "../../middleware/auth";
import { authorizePrivateMedia, openPrivateVariant } from "./private-access";

const PrivateMediaParamSchema = z.object({ mediaId: z.uuid(), variant: z.enum(mediaVariants) });

export const mediaRoutes = createRouter().openapi(
  createRoute({
    method: "get",
    path: "/media/private/{mediaId}/{variant}",
    tags: ["Media"],
    security: cookieAuth,
    middleware: [requireUser] as const,
    request: { params: PrivateMediaParamSchema },
    responses: {
      200: { description: "File WebP privat", content: { "image/webp": { schema: z.string() } } },
      ...errorResponses,
    },
  }),
  async (c) => {
    const { mediaId, variant } = c.req.valid("param");
    const media = await authorizePrivateMedia(c.var.user, mediaId, {
      ipAddress: c.var.clientIp,
      userAgent: c.req.header("user-agent") ?? null,
    });
    const stream = await openPrivateVariant(media, variant);
    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'",
        "Content-Disposition": "inline",
        "Cross-Origin-Resource-Policy": "same-site",
      },
    });
  },
);
