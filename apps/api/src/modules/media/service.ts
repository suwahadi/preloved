import { type MediaBucket, type MediaPurpose, mediaVariants } from "@preloved/shared";
import { and, eq, inArray, lt, sql } from "drizzle-orm";
import type { Context } from "hono";
import { getEnv } from "../../config/env";
import { type DbExecutor, db } from "../../db/client";
import { type MediaVariantsJson, mediaObjects } from "../../db/schema";
import { AppError } from "../../lib/errors";
import { jobs } from "../../lib/jobs/queue";
import { logger } from "../../lib/logger";
import { assertFileSize, processImageLimited } from "../../lib/media/processor";
import { enforceRateLimit, HOUR } from "../../lib/rate-limit";
import { getStorage } from "../../lib/storage";
import { now } from "../../lib/time/clock";
import { siteKeys } from "../site/repository";

export type StoredMedia = typeof mediaObjects.$inferInsert & { id: string; keyPrefix: string };

export function variantKeys(keyPrefix: string): string[] {
  const prefix = keyPrefix.replace(/^\/+|\/+$/g, "");
  return mediaVariants.map((variant) => `${prefix}/${variant}.webp`);
}

export function enforceUploadRate(userId: string, files = 1): void {
  for (let index = 0; index < files; index += 1) {
    enforceRateLimit("media-upload", userId, getEnv().UPLOAD_RATE_PER_HOUR, HOUR);
  }
}

export type MultipartForm = { fields: Record<string, string>; files: Uint8Array[] };

export async function readMultipartForm(
  c: Context,
  options: { maxFiles: number; minFiles: number },
): Promise<MultipartForm> {
  const contentType = c.req.header("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data")) {
    throw new AppError("UNSUPPORTED_FILE_TYPE", 415);
  }
  let body: Record<string, string | File | (string | File)[]>;
  try {
    body = await c.req.parseBody({ all: true });
  } catch {
    throw new AppError("VALIDATION_ERROR", 422, {
      details: [{ field: "file", message: "Form tidak valid." }],
    });
  }
  const files: File[] = [];
  const fields: Record<string, string> = {};
  for (const [name, value] of Object.entries(body)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item instanceof File) files.push(item);
      else if (typeof item === "string" && !(name in fields)) fields[name] = item;
    }
  }
  if (files.length < options.minFiles) {
    throw new AppError("VALIDATION_ERROR", 422, {
      details: [{ field: "file", message: "File wajib diunggah." }],
    });
  }
  if (files.length > options.maxFiles) throw new AppError("TOO_MANY_FILES", 422);
  for (const file of files) assertFileSize(file.size);
  return {
    fields,
    files: await Promise.all(files.map(async (file) => new Uint8Array(await file.arrayBuffer()))),
  };
}

export async function readUploadFiles(c: Context, maxFiles: number): Promise<Uint8Array[]> {
  return (await readMultipartForm(c, { maxFiles, minFiles: 1 })).files;
}

export async function storeImage(options: {
  bytes: Uint8Array;
  bucket: MediaBucket;
  purpose: MediaPurpose;
  uploadedBy: string;
  keyPrefix: (mediaId: string) => string;
}): Promise<StoredMedia> {
  const processed = await processImageLimited(options.bytes);
  const id = Bun.randomUUIDv7();
  const keyPrefix = options.keyPrefix(id);
  const storage = getStorage();
  const uploaded: string[] = [];
  try {
    for (const variant of mediaVariants) {
      const key = `${keyPrefix}/${variant}.webp`;
      await storage.putObject(options.bucket, key, processed.variants[variant].data, "image/webp");
      uploaded.push(key);
    }
  } catch (error) {
    await storage.deleteObjects(options.bucket, uploaded).catch(() => undefined);
    throw error;
  }
  const variants: MediaVariantsJson = {
    thumb: {
      w: processed.variants.thumb.width,
      h: processed.variants.thumb.height,
      bytes: processed.variants.thumb.bytes,
    },
    medium: {
      w: processed.variants.medium.width,
      h: processed.variants.medium.height,
      bytes: processed.variants.medium.bytes,
    },
    large: {
      w: processed.variants.large.width,
      h: processed.variants.large.height,
      bytes: processed.variants.large.bytes,
    },
  };
  return {
    id,
    bucket: options.bucket,
    purpose: options.purpose,
    keyPrefix,
    variants,
    width: processed.width,
    height: processed.height,
    uploadedBy: options.uploadedBy,
    status: "active",
  };
}

export async function discardStoredMedia(media: Pick<StoredMedia, "bucket" | "keyPrefix">): Promise<void> {
  try {
    await getStorage().deleteObjects(media.bucket, variantKeys(media.keyPrefix));
  } catch (error) {
    logger.warn("media_discard_failed", {
      key_prefix: media.keyPrefix,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

export async function withStoredMedia<T>(media: StoredMedia, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    await discardStoredMedia(media);
    throw error;
  }
}

export async function markMediaForDeletion(executor: DbExecutor, mediaIds: string[]): Promise<void> {
  if (mediaIds.length === 0) return;
  await executor
    .update(mediaObjects)
    .set({ status: "pending_delete" })
    .where(inArray(mediaObjects.id, mediaIds));
}

export async function purgeMedia(mediaIds: string[]): Promise<{ purged: number; failed: number }> {
  if (mediaIds.length === 0) return { purged: 0, failed: 0 };
  const rows = await db
    .select({ id: mediaObjects.id, bucket: mediaObjects.bucket, keyPrefix: mediaObjects.keyPrefix })
    .from(mediaObjects)
    .where(and(inArray(mediaObjects.id, mediaIds), eq(mediaObjects.status, "pending_delete")));
  let purged = 0;
  let failed = 0;
  for (const row of rows) {
    try {
      await getStorage().deleteObjects(row.bucket, variantKeys(row.keyPrefix));
      await db.delete(mediaObjects).where(eq(mediaObjects.id, row.id));
      purged += 1;
    } catch (error) {
      failed += 1;
      logger.warn("media_purge_failed", {
        media_id: row.id,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return { purged, failed };
}

export async function deleteMediaAfterCommit(mediaIds: string[]): Promise<void> {
  if (mediaIds.length === 0) return;
  const result = await purgeMedia(mediaIds);
  if (result.failed > 0) {
    await jobs().send("media.delete-objects", { media_ids: mediaIds });
  }
}

export async function handleDeleteObjectsJob(data: Record<string, unknown>): Promise<void> {
  const ids = Array.isArray(data.media_ids)
    ? data.media_ids.filter((id): id is string => typeof id === "string")
    : [];
  const result = await purgeMedia(ids);
  if (result.failed > 0) throw new Error(`media purge failed for ${result.failed} object(s)`);
}

const ORPHAN_AGE_MS = 24 * HOUR;

const referencedMediaSql = sql`
  exists (select 1 from product_images pi where pi.media_id = media_objects.id)
  or exists (select 1 from users u where u.avatar_media_id = media_objects.id)
  or exists (select 1 from message_attachments ma where ma.media_id = media_objects.id)
  or exists (select 1 from categories c where c.image_media_id = media_objects.id)
  or exists (select 1 from hero_slides h where h.image_media_id = media_objects.id)
  or exists (
    select 1 from platform_settings ps
    where ps.key = ${siteKeys.welcomeImage} and ps.value = to_jsonb(media_objects.id::text)
  )
`;

export async function sweepOrphanMedia(): Promise<{
  storageObjects: number;
  storageBytes: number;
  pendingDeleted: number;
  unreferenced: number;
}> {
  const cutoff = new Date(now().getTime() - ORPHAN_AGE_MS);
  const storage = getStorage();
  let storageObjects = 0;
  let storageBytes = 0;
  for (const bucket of ["public", "private"] as const) {
    let token: string | undefined;
    do {
      const page = await storage.listObjects(bucket, token ? { continuationToken: token } : {});
      const candidates = page.objects.filter(
        (object) => !object.lastModified || object.lastModified.getTime() < cutoff.getTime(),
      );
      const ids = [
        ...new Set(
          candidates
            .map((object) => object.key.split("/").at(-2))
            .filter((id): id is string => typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id)),
        ),
      ];
      const known = ids.length
        ? new Set(
            (
              await db.select({ id: mediaObjects.id }).from(mediaObjects).where(inArray(mediaObjects.id, ids))
            ).map((row) => row.id),
          )
        : new Set<string>();
      const orphanKeys = candidates.filter((object) => {
        const id = object.key.split("/").at(-2);
        return !id || !known.has(id);
      });
      if (orphanKeys.length > 0) {
        await storage.deleteObjects(
          bucket,
          orphanKeys.map((object) => object.key),
        );
        storageObjects += orphanKeys.length;
        storageBytes += orphanKeys.reduce((sum, object) => sum + object.size, 0);
      }
      token = page.nextToken ?? undefined;
    } while (token);
  }

  const pending = await db
    .select({ id: mediaObjects.id })
    .from(mediaObjects)
    .where(eq(mediaObjects.status, "pending_delete"));
  const pendingResult = await purgeMedia(pending.map((row) => row.id));

  const unreferenced = await db
    .update(mediaObjects)
    .set({ status: "pending_delete" })
    .where(
      and(
        eq(mediaObjects.status, "active"),
        lt(mediaObjects.createdAt, cutoff),
        inArray(mediaObjects.purpose, ["product", "avatar", "chat", "category", "hero"]),
        sql`not (${referencedMediaSql})`,
      ),
    )
    .returning({ id: mediaObjects.id });
  const unreferencedResult = await purgeMedia(unreferenced.map((row) => row.id));

  const summary = {
    storageObjects,
    storageBytes,
    pendingDeleted: pendingResult.purged,
    unreferenced: unreferencedResult.purged,
  };
  logger.info("media_orphan_sweep", summary);
  return summary;
}
