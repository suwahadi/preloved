import { describe, expect, test } from "bun:test";
import sharp from "sharp";
import { AppError } from "../../src/lib/errors";
import { detectImageType, processImage, Semaphore } from "../../src/lib/media/processor";
import * as corpus from "../fixtures/media/corpus";

async function rejection(bytes: Uint8Array): Promise<string> {
  try {
    await processImage(bytes);
  } catch (error) {
    if (error instanceof AppError) return error.code;
    throw error;
  }
  throw new Error("expected rejection");
}

function containsMarker(bytes: Uint8Array): boolean {
  return Buffer.from(bytes).includes(Buffer.from("xss-payload-marker"));
}

describe("detectImageType", () => {
  test("reads magic bytes only", async () => {
    expect(detectImageType(await corpus.validJpeg(400, 400))).toBe("jpeg");
    expect(detectImageType(await corpus.validPng(400, 400))).toBe("png");
    expect(detectImageType(await corpus.validWebp(400, 400))).toBe("webp");
    expect(detectImageType(await corpus.gifImage())).toBeNull();
    expect(detectImageType(corpus.svgWithScript())).toBeNull();
    expect(detectImageType(corpus.htmlRenamed())).toBeNull();
    expect(detectImageType(new Uint8Array())).toBeNull();
  });
});

describe("processImage", () => {
  test("produces three WebP variants within size limits", async () => {
    const result = await processImage(await corpus.validJpeg(2400, 3000));
    expect(result.variants.large.width).toBe(1280);
    expect(result.variants.large.height).toBe(1600);
    expect(result.variants.medium.height).toBe(800);
    expect(result.variants.thumb.height).toBe(400);
    for (const variant of Object.values(result.variants)) {
      expect(detectImageType(variant.data)).toBe("webp");
      expect(variant.bytes).toBe(variant.data.byteLength);
    }
  });

  test("never enlarges small images", async () => {
    const result = await processImage(await corpus.validPng(600, 600));
    expect(result.variants.large.width).toBe(600);
    expect(result.variants.medium.width).toBe(600);
    expect(result.variants.thumb.width).toBe(400);
  });

  test("applies EXIF orientation and strips metadata payloads", async () => {
    const rotated = await processImage(await corpus.rotatedJpeg());
    expect(rotated.width).toBe(400);
    expect(rotated.height).toBe(900);

    const payload = await processImage(await corpus.jpegWithExifPayload());
    for (const variant of Object.values(payload.variants)) {
      expect(containsMarker(variant.data)).toBe(false);
      const metadata = await sharp(variant.data).metadata();
      expect(metadata.exif).toBeUndefined();
    }
  });

  test("cleans polyglot and trailing payloads", async () => {
    for (const file of [await corpus.polyglotJpegHtml(), await corpus.pngWithTrailingData()]) {
      expect(containsMarker(file)).toBe(true);
      const result = await processImage(file);
      for (const variant of Object.values(result.variants)) expect(containsMarker(variant.data)).toBe(false);
    }
  });

  test("rejects the dangerous corpus", async () => {
    expect(await rejection(corpus.htmlRenamed())).toBe("UNSUPPORTED_FILE_TYPE");
    expect(await rejection(corpus.phpRenamed())).toBe("UNSUPPORTED_FILE_TYPE");
    expect(await rejection(corpus.svgWithScript())).toBe("UNSUPPORTED_FILE_TYPE");
    expect(await rejection(corpus.fakeHeic())).toBe("UNSUPPORTED_FILE_TYPE");
    expect(await rejection(await corpus.gifImage())).toBe("UNSUPPORTED_FILE_TYPE");
    expect(await rejection(await corpus.tiffImage())).toBe("UNSUPPORTED_FILE_TYPE");
    expect(await rejection(await corpus.animatedWebp())).toBe("IMAGE_ANIMATED");
    expect(await rejection(corpus.decompressionBombPng())).toBe("IMAGE_TOO_MANY_PIXELS");
    expect(await rejection(await corpus.truncatedJpeg())).toBe("IMAGE_INVALID");
    expect(await rejection(new Uint8Array())).toBe("IMAGE_INVALID");
    expect(await rejection(await corpus.tinyJpeg())).toBe("IMAGE_TOO_SMALL");
    expect(await rejection(await corpus.extremeAspectJpeg())).toBe("IMAGE_BAD_ASPECT_RATIO");
    expect(await rejection(corpus.oversizedFile())).toBe("FILE_TOO_LARGE");
  });
});

describe("Semaphore", () => {
  test("limits concurrency and times out waiters", async () => {
    const semaphore = new Semaphore(() => 1, 50);
    const release = await semaphore.acquire();
    expect(semaphore.active).toBe(1);
    const waiting = semaphore.acquire();
    expect(semaphore.waiting).toBe(1);
    release();
    const second = await waiting;
    expect(semaphore.active).toBe(1);
    const timedOut = semaphore.acquire().catch((error: AppError) => error.code);
    expect(await timedOut).toBe("UPLOAD_BUSY");
    second();
    expect(semaphore.active).toBe(0);
  });
});
