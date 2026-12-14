import { and, eq, isNull } from "drizzle-orm";
import { db } from "../db/client";
import { brands } from "../db/schema";
import { brandLogoKeyPrefix } from "../lib/media/urls";
import { brandArtworkImage } from "./seed-brand-artwork";
import { storeSeedMedia } from "./seed-media";
import { assertSeedAllowed } from "./seed-support";

function storeBrandLogo(brandId: string, bytes: Uint8Array): Promise<boolean> {
  return storeSeedMedia(bytes, {
    purpose: "brand",
    keyPrefix: (mediaId) => brandLogoKeyPrefix(brandId, mediaId),
    failureWarning: "logo brand tidak bisa diunggah. Brand tetap menampilkan inisial",
    claim: async (tx) => {
      const [current] = await tx
        .select({ logoMediaId: brands.logoMediaId, status: brands.status })
        .from(brands)
        .where(eq(brands.id, brandId))
        .for("update");
      return Boolean(current && current.status === "active" && !current.logoMediaId);
    },
    attach: async (tx, mediaId) => {
      await tx.update(brands).set({ logoMediaId: mediaId }).where(eq(brands.id, brandId));
    },
  });
}

export async function seedDemoBrandLogos(): Promise<number> {
  assertSeedAllowed();
  const rows = await db
    .select({ id: brands.id, slug: brands.slug, name: brands.name })
    .from(brands)
    .where(and(eq(brands.status, "active"), isNull(brands.logoMediaId)));
  let seeded = 0;
  for (const row of rows) {
    const bytes = await brandArtworkImage(row.slug, row.name);
    if (!bytes) continue;
    if (await storeBrandLogo(row.id, bytes)) seeded += 1;
  }
  return seeded;
}
