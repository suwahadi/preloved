import { OpenAPIHono, z } from "@hono/zod-openapi";
import type { ZodError } from "zod";
import type { AppEnv } from "../types";
import { validationError } from "./errors";

z.config(z.locales.id());

export function zodIssuesToDetails(error: ZodError): Array<{ field: string; message: string }> {
  return error.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.map(String).join(".") : "_",
    message: issue.message,
  }));
}

export function createRouter() {
  return new OpenAPIHono<AppEnv>({
    defaultHook: (result) => {
      if (!result.success) {
        throw validationError(zodIssuesToDetails(result.error));
      }
    },
  });
}

export const ErrorSchema = z
  .object({
    error: z.object({
      code: z.string(),
      message: z.string(),
      details: z.array(z.object({ field: z.string(), message: z.string() })).optional(),
      request_id: z.string(),
    }),
  })
  .openapi("Error");

export const errorResponses = {
  400: { description: "Permintaan tidak valid", content: { "application/json": { schema: ErrorSchema } } },
  401: { description: "Belum login", content: { "application/json": { schema: ErrorSchema } } },
  403: { description: "Akses ditolak", content: { "application/json": { schema: ErrorSchema } } },
  404: { description: "Tidak ditemukan", content: { "application/json": { schema: ErrorSchema } } },
  409: { description: "Konflik status", content: { "application/json": { schema: ErrorSchema } } },
  422: { description: "Validasi gagal", content: { "application/json": { schema: ErrorSchema } } },
  429: { description: "Terlalu banyak permintaan", content: { "application/json": { schema: ErrorSchema } } },
} as const;

export const cookieAuth = [{ cookieAuth: [] }];

export function jsonContent<T extends z.ZodType>(schema: T, description: string) {
  return { description, content: { "application/json": { schema } } };
}

export function jsonRequestBody<T extends z.ZodType>(schema: T) {
  return { body: { content: { "application/json": { schema } }, required: true } };
}

const isFile = (value: unknown): value is File => value instanceof File;

export const uploadFileField = z
  .custom<File | File[]>((value) => isFile(value) || (Array.isArray(value) && value.every(isFile)), {
    error: "File wajib diunggah.",
  })
  .openapi({ type: "string", format: "binary" });

export const UploadFileSchema = z.object({ file: uploadFileField }).openapi("UploadFile");

export const multipartRequestBody = {
  body: { content: { "multipart/form-data": { schema: UploadFileSchema } }, required: true },
};

export const uploadErrorResponses = {
  413: { description: "File terlalu besar", content: { "application/json": { schema: ErrorSchema } } },
  415: {
    description: "Format file tidak didukung",
    content: { "application/json": { schema: ErrorSchema } },
  },
  503: { description: "Server sibuk", content: { "application/json": { schema: ErrorSchema } } },
} as const;

export function dataEnvelope<T extends z.ZodType>(schema: T) {
  return z.object({ data: schema });
}

export const OffsetMetaSchema = z.object({
  page: z.number().int(),
  limit: z.number().int(),
  total: z.number().int(),
  total_pages: z.number().int(),
});

export const CursorMetaSchema = z.object({
  next_cursor: z.string().nullable(),
  limit: z.number().int(),
});

export function offsetEnvelope<T extends z.ZodType>(schema: T) {
  return z.object({ data: z.array(schema), meta: OffsetMetaSchema });
}

export function cursorEnvelope<T extends z.ZodType>(schema: T) {
  return z.object({ data: z.array(schema), meta: CursorMetaSchema });
}

export const OkSchema = z.object({ data: z.object({ ok: z.literal(true) }) });

export const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const CursorQuerySchema = z.object({
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const UuidParamSchema = z.object({ id: z.uuid() });

export const IdempotencyHeaderSchema = z.object({
  "idempotency-key": z.string().min(8).max(100).openapi({ description: "Kunci idempotensi unik per aksi" }),
});

export const csvList = (maxItems = 20) =>
  z
    .string()
    .optional()
    .transform((value) =>
      value
        ? [
            ...new Set(
              value
                .split(",")
                .map((item) => item.trim())
                .filter((item) => item.length > 0),
            ),
          ]
        : [],
    )
    .pipe(z.array(z.string().max(100)).max(maxItems, { error: `Maksimal ${maxItems} nilai.` }));

export function offsetMeta(page: number, limit: number, total: number) {
  return { page, limit, total, total_pages: total === 0 ? 0 : Math.ceil(total / limit) };
}

export function encodeCursor(parts: Record<string, string | number>): string {
  return Buffer.from(JSON.stringify(parts)).toString("base64url");
}

export function decodeCursor<T extends Record<string, string | number>>(
  cursor: string | undefined,
): T | null {
  if (!cursor) return null;
  try {
    return JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}
