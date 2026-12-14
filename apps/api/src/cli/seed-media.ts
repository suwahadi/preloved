import { mediaVariants } from "@preloved/shared";
import { db, type Transaction } from "../db/client";
import { mediaObjects } from "../db/schema";
import { processImage } from "../lib/media/processor";
import { getStorage } from "../lib/storage";

export type SeedMediaTarget = {
  purpose: "category" | "brand";
  keyPrefix: (mediaId: string) => string;
  failureWarning: string;
  claim: (tx: Transaction) => Promise<boolean>;
  attach: (tx: Transaction, mediaId: string) => Promise<void>;
};

export async function storeSeedMedia(bytes: Uint8Array, target: SeedMediaTarget): Promise<boolean> {
  const processed = await processImage(bytes);
  const id = Bun.randomUUIDv7();
  const keyPrefix = target.keyPrefix(id);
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
      `Peringatan: ${target.failureWarning} (${error instanceof Error ? error.message : String(error)}).`,
    );
    return false;
  }
  const attached = await db.transaction(async (tx) => {
    if (!(await target.claim(tx))) return false;
    await tx.insert(mediaObjects).values({
      id,
      bucket: "public",
      purpose: target.purpose,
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
    await target.attach(tx, id);
    return true;
  });
  if (!attached) await storage.deleteObjects("public", uploaded).catch(() => undefined);
  return attached;
}
