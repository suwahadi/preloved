import { and, eq, isNull } from "drizzle-orm";
import { db } from "../db/client";
import { categories } from "../db/schema";
import { categoryImageKeyPrefix } from "../lib/media/urls";
import { categoryArtworkImage } from "./seed-category-artwork";
import { storeSeedMedia } from "./seed-media";
import { assertSeedAllowed } from "./seed-support";

function storeCategoryImage(categoryId: string, bytes: Uint8Array): Promise<boolean> {
  return storeSeedMedia(bytes, {
    purpose: "category",
    keyPrefix: (mediaId) => categoryImageKeyPrefix(categoryId, mediaId),
    failureWarning: "thumbnail kategori tidak bisa diunggah. Kategori tetap tanpa gambar",
    claim: async (tx) => {
      const [current] = await tx
        .select({ imageMediaId: categories.imageMediaId })
        .from(categories)
        .where(eq(categories.id, categoryId))
        .for("update");
      return Boolean(current && !current.imageMediaId);
    },
    attach: async (tx, mediaId) => {
      await tx.update(categories).set({ imageMediaId: mediaId }).where(eq(categories.id, categoryId));
    },
  });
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
