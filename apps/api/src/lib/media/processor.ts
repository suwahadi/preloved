import { IMAGE_MAX_ASPECT_RATIO, IMAGE_MIN_SIDE, type MediaVariant } from "@preloved/shared";
import sharp from "sharp";
import { getEnv } from "../../config/env";
import { AppError } from "../errors";

export type DetectedImageType = "jpeg" | "png" | "webp";

export type ProcessedVariant = { data: Uint8Array; width: number; height: number; bytes: number };

export type ProcessedImage = {
  variants: Record<MediaVariant, ProcessedVariant>;
  width: number;
  height: number;
};

export const VARIANT_SPECS: Record<MediaVariant, { maxSide: number; quality: number }> = {
  thumb: { maxSide: 400, quality: 75 },
  medium: { maxSide: 800, quality: 80 },
  large: { maxSide: 1600, quality: 82 },
};

export const MIN_IMAGE_SIDE = IMAGE_MIN_SIDE;
export const MAX_ASPECT_RATIO = IMAGE_MAX_ASPECT_RATIO;

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((value, index) => bytes[offset + index] === value);
}

export function detectImageType(bytes: Uint8Array): DetectedImageType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "jpeg";
  if (startsWith(bytes, PNG_SIGNATURE)) return "png";
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) {
    return "webp";
  }
  return null;
}

export function maxFileBytes(): number {
  return Math.floor(getEnv().MEDIA_MAX_FILE_MB * 1024 * 1024);
}

export function assertFileSize(size: number): void {
  if (size === 0) throw new AppError("IMAGE_INVALID", 422);
  if (size > maxFileBytes()) throw new AppError("FILE_TOO_LARGE", 413);
}

async function readMetadata(bytes: Uint8Array, maxPixels: number) {
  try {
    return await sharp(bytes, { failOn: "error", limitInputPixels: maxPixels, pages: -1 }).metadata();
  } catch (error) {
    if (error instanceof Error && /pixel limit/i.test(error.message)) {
      throw new AppError("IMAGE_TOO_MANY_PIXELS", 422);
    }
    throw new AppError("IMAGE_INVALID", 422);
  }
}

function orientedSize(metadata: { width?: number; height?: number; orientation?: number }) {
  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;
  return (metadata.orientation ?? 1) >= 5 ? { width: height, height: width } : { width, height };
}

async function renderVariant(
  bytes: Uint8Array,
  variant: MediaVariant,
  maxPixels: number,
): Promise<ProcessedVariant> {
  const spec = VARIANT_SPECS[variant];
  try {
    const { data, info } = await sharp(bytes, { failOn: "error", limitInputPixels: maxPixels })
      .rotate()
      .resize({
        width: spec.maxSide,
        height: spec.maxSide,
        fit: "inside",
        withoutEnlargement: true,
      })
      .toColorspace("srgb")
      .webp({ quality: spec.quality, effort: 4 })
      .toBuffer({ resolveWithObject: true });
    return { data: new Uint8Array(data), width: info.width, height: info.height, bytes: info.size };
  } catch {
    throw new AppError("IMAGE_INVALID", 422);
  }
}

export async function processImage(bytes: Uint8Array): Promise<ProcessedImage> {
  assertFileSize(bytes.byteLength);
  const type = detectImageType(bytes);
  if (!type) throw new AppError("UNSUPPORTED_FILE_TYPE", 415);
  const maxPixels = getEnv().MEDIA_MAX_PIXELS;
  const metadata = await readMetadata(bytes, maxPixels);
  if (metadata.format !== type) throw new AppError("IMAGE_INVALID", 422);
  if ((metadata.pages ?? 1) > 1) throw new AppError("IMAGE_ANIMATED", 422);
  const { width, height } = orientedSize(metadata);
  if (width * height > maxPixels) throw new AppError("IMAGE_TOO_MANY_PIXELS", 422);
  if (width < MIN_IMAGE_SIDE || height < MIN_IMAGE_SIDE) throw new AppError("IMAGE_TOO_SMALL", 422);
  if (Math.max(width, height) / Math.min(width, height) > MAX_ASPECT_RATIO) {
    throw new AppError("IMAGE_BAD_ASPECT_RATIO", 422);
  }
  const large = await renderVariant(bytes, "large", maxPixels);
  const medium = await renderVariant(bytes, "medium", maxPixels);
  const thumb = await renderVariant(bytes, "thumb", maxPixels);
  return { variants: { thumb, medium, large }, width: large.width, height: large.height };
}

type Waiter = { resolve: () => void; timer: ReturnType<typeof setTimeout> };

export class Semaphore {
  #active = 0;
  readonly #waiters: Waiter[] = [];

  constructor(
    private readonly limit: () => number,
    private readonly timeoutMs: number,
  ) {}

  async acquire(): Promise<() => void> {
    if (this.#active < this.limit()) {
      this.#active += 1;
      return () => this.#release();
    }
    await new Promise<void>((resolve, reject) => {
      const waiter: Waiter = {
        resolve,
        timer: setTimeout(() => {
          const index = this.#waiters.indexOf(waiter);
          if (index >= 0) this.#waiters.splice(index, 1);
          reject(new AppError("UPLOAD_BUSY", 503, { headers: { "Retry-After": "5" } }));
        }, this.timeoutMs),
      };
      this.#waiters.push(waiter);
    });
    this.#active += 1;
    return () => this.#release();
  }

  #release(): void {
    this.#active -= 1;
    const next = this.#waiters.shift();
    if (next) {
      clearTimeout(next.timer);
      next.resolve();
    }
  }

  get active(): number {
    return this.#active;
  }

  get waiting(): number {
    return this.#waiters.length;
  }
}

const mediaSemaphore = new Semaphore(() => getEnv().MEDIA_PROCESS_CONCURRENCY, 30_000);

export async function processImageLimited(bytes: Uint8Array): Promise<ProcessedImage> {
  const release = await mediaSemaphore.acquire();
  try {
    return await processImage(bytes);
  } finally {
    release();
  }
}
