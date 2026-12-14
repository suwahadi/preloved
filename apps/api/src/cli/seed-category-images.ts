import { mediaVariants } from "@preloved/shared";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "../db/client";
import { categories, mediaObjects } from "../db/schema";
import { processImage } from "../lib/media/processor";
import { categoryImageKeyPrefix } from "../lib/media/urls";
import { getStorage } from "../lib/storage";
import { categoryArtworkImage } from "./seed-category-artwork";
import { assertSeedAllowed } from "./seed-support";

async function storeCategoryImage(categoryId: string, bytes: Uint8Array): Promise<boolean> {
  const processed = await processImage(bytes);
  const id = Bun.randomUUIDv7();
  const keyPrefix = categoryImageKeyPrefix(categoryId, id);
  const storage = getStorage();
  const uploaded: string[] = [];
  try {
    for (const variant of mediaVariants) {
      const key = `${keyPrefix}/${variant}.webp`;
      await storage.putObject("public", key, processed.variants[variant].data, "image/webp");
      uploaded.push(key);
    }
  } catch (error) {
    await storage.deleteObjects("public", uploaded).catch(() => undefined);
    console.warn(
      `Peringatan: thumbnail kategori tidak bisa diunggah (${error instanceof Error ? error.message : String(error)}). Kategori tetap tanpa gambar.`,
    );
    return false;
  }
  const attached = await db.transaction(async (tx) => {
    const [current] = await tx
      .select({ imageMediaId: categories.imageMediaId })
      .from(categories)
      .where(eq(categories.id, categoryId))
      .for("update");
    if (!current || current.imageMediaId) return false;
    await tx.insert(mediaObjects).values({
      id,
      bucket: "public",
      purpose: "category",
      keyPrefix,
      variants: {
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
      },
      width: processed.width,
      height: processed.height,
      uploadedBy: null,
      status: "active",
    });
    await tx.update(categories).set({ imageMediaId: id }).where(eq(categories.id, categoryId));
    return true;
  });
  if (!attached) await storage.deleteObjects("public", uploaded).catch(() => undefined);
  return attached;
}

export async function seedDemoCategoryImages(): Promise<number> {
  assertSeedAllowed();
  const rows = await db
    .select({ id: categories.id, slug: categories.slug })
    .from(categories)
    .where(and(isNull(categories.parentId), isNull(categories.imageMediaId)));
  let seeded = 0;
  for (const row of rows) {
    const bytes = await categoryArtworkImage(row.slug);
    if (!bytes) continue;
    if (await storeCategoryImage(row.id, bytes)) seeded += 1;
  }
  return seeded;
}
