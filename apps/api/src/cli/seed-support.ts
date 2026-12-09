import { mediaVariants } from "@preloved/shared";
import sharp from "sharp";
import { getEnv } from "../config/env";
import { db } from "../db/client";
import { mediaObjects } from "../db/schema";
import { processImage } from "../lib/media/processor";
import { getStorage } from "../lib/storage";

const palette: Array<[number, number, number]> = [
  [229, 222, 211],
  [44, 62, 80],
  [192, 57, 43],
  [39, 174, 96],
  [41, 128, 185],
  [142, 68, 173],
  [243, 156, 18],
  [127, 140, 141],
  [211, 84, 0],
  [22, 160, 133],
  [52, 73, 94],
  [236, 240, 241],
];

export function assertSeedAllowed(): void {
  const env = getEnv();
  if (env.APP_ENV === "production" || env.NODE_ENV === "production") {
    throw new Error("Seed demo dan seed performa tidak boleh dijalankan di produksi.");
  }
}

export async function placeholderImage(index: number): Promise<Uint8Array> {
  const base = palette[index % palette.length] ?? [200, 200, 200];
  const accent = palette[(index * 5 + 3) % palette.length] ?? [100, 100, 100];
  const width = 900;
  const height = 1200;
  const stripe = 120 + ((index * 37) % 260);
  const overlay = await sharp({
    create: { width, height: stripe, channels: 3, background: { r: accent[0], g: accent[1], b: accent[2] } },
  })
    .png()
    .toBuffer();
  const output = await sharp({
    create: { width, height, channels: 3, background: { r: base[0], g: base[1], b: base[2] } },
  })
    .composite([{ input: overlay, top: Math.floor((height - stripe) / 2), left: 0 }])
    .png()
    .toBuffer();
  return new Uint8Array(output);
}

let storageWarningShown = false;

export async function seedPlaceholderMedia(options: {
  index: number;
  uploadedBy: string;
  keyPrefix: (mediaId: string) => string;
}): Promise<string> {
  const processed = await processImage(await placeholderImage(options.index));
  const id = Bun.randomUUIDv7();
  const keyPrefix = options.keyPrefix(id);
  try {
    for (const variant of mediaVariants) {
      await getStorage().putObject(
        "public",
        `${keyPrefix}/${variant}.webp`,
        processed.variants[variant].data,
        "image/webp",
      );
    }
  } catch (error) {
    if (!storageWarningShown) {
      storageWarningShown = true;
      console.warn(
        `Peringatan: object storage tidak bisa diakses (${error instanceof Error ? error.message : String(error)}). Data tetap dibuat, tetapi foto tidak tersedia.`,
      );
    }
  }
  await db.insert(mediaObjects).values({
    id,
    bucket: "public",
    purpose: "product",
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
    uploadedBy: options.uploadedBy,
    status: "active",
  });
  return id;
}

export const majorCityCodes = [
  "31.71",
  "31.72",
  "31.73",
  "31.74",
  "31.75",
  "32.73",
  "35.78",
  "32.75",
  "32.76",
  "36.71",
  "12.71",
  "33.74",
  "34.71",
  "51.71",
  "73.71",
  "16.71",
  "32.01",
  "32.04",
  "35.15",
  "64.72",
];

export const titleAdjectives = [
  "Original",
  "Preloved Mulus",
  "Like New",
  "Second Bagus",
  "Jarang Pakai",
  "Premium",
  "Vintage",
  "Oversize",
  "Slim Fit",
  "Limited",
];

export const descriptionTemplates = [
  "Kondisi masih bagus, tidak ada noda atau sobek. Dipakai beberapa kali saja. Ukuran sesuai label.",
  "Barang original, dibeli di toko resmi. Bahan masih tebal dan warna belum pudar. Cocok untuk harian.",
  "Preloved terawat dari lemari pribadi. Sudah dicuci bersih dan siap pakai. Tanya-tanya dulu boleh.",
  "Jarang dipakai karena kekecilan. Detail jahitan rapi, tidak ada cacat. Foto sesuai barang asli.",
  "Koleksi pribadi, dijual karena pindahan. Ada sedikit tanda pemakaian wajar, lihat foto detail.",
];
