import { crc32 } from "node:zlib";
import sharp from "sharp";

export const PAYLOAD_MARKER = "<script>alert('xss-payload-marker')</script>";

function pngChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const typeAndData = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typeAndData) >>> 0);
  return Buffer.concat([length, typeAndData, crc]);
}

export async function validJpeg(width = 800, height = 1000, color = "#3366cc"): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: color } })
    .jpeg({ quality: 85 })
    .toBuffer();
}

export async function validPng(width = 600, height = 600): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 4, background: "#22aa5580" } })
    .png()
    .toBuffer();
}

export async function validWebp(width = 500, height = 700): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: "#aa2255" } })
    .webp()
    .toBuffer();
}

export async function jpegWithExifPayload(): Promise<Buffer> {
  return sharp({ create: { width: 640, height: 480, channels: 3, background: "#884400" } })
    .withExif({ IFD0: { ImageDescription: PAYLOAD_MARKER, Make: "PayloadCam" } })
    .jpeg()
    .toBuffer();
}

export async function rotatedJpeg(): Promise<Buffer> {
  return sharp({ create: { width: 900, height: 400, channels: 3, background: "#448800" } })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();
}

export async function polyglotJpegHtml(): Promise<Buffer> {
  return Buffer.concat([
    await validJpeg(400, 400),
    Buffer.from(`<html><body>${PAYLOAD_MARKER}</body></html>`),
  ]);
}

export async function pngWithTrailingData(): Promise<Buffer> {
  return Buffer.concat([await validPng(400, 400), Buffer.from(PAYLOAD_MARKER)]);
}

export function decompressionBombPng(width = 30000, height = 30000): Buffer {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.writeUInt8(8, 8);
  header.writeUInt8(0, 9);
  header.writeUInt8(0, 10);
  header.writeUInt8(0, 11);
  header.writeUInt8(0, 12);
  return Buffer.concat([
    signature,
    pngChunk("IHDR", header),
    pngChunk("IDAT", Buffer.from([0x78, 0x9c, 0x03, 0x00, 0x00, 0x00, 0x00, 0x01])),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

export async function animatedWebp(): Promise<Buffer> {
  const first = await sharp({ create: { width: 400, height: 400, channels: 3, background: "#ff0000" } })
    .png()
    .toBuffer();
  const second = await sharp({ create: { width: 400, height: 400, channels: 3, background: "#0000ff" } })
    .png()
    .toBuffer();
  return sharp([first, second], { join: { animated: true } })
    .webp()
    .toBuffer();
}

export async function gifImage(): Promise<Buffer> {
  return sharp({ create: { width: 400, height: 400, channels: 3, background: "#00ff00" } })
    .gif()
    .toBuffer();
}

export async function tiffImage(): Promise<Buffer> {
  return sharp({ create: { width: 400, height: 400, channels: 3, background: "#0f0f0f" } })
    .tiff()
    .toBuffer();
}

export function svgWithScript(): Buffer {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><script>${PAYLOAD_MARKER}</script><rect width="400" height="400"/></svg>`,
  );
}

export function fakeHeic(): Buffer {
  return Buffer.concat([
    Buffer.from([0x00, 0x00, 0x00, 0x18]),
    Buffer.from("ftypheic", "ascii"),
    Buffer.alloc(64, 1),
  ]);
}

export function htmlRenamed(): Buffer {
  return Buffer.from(`<!DOCTYPE html><html><body>${PAYLOAD_MARKER}</body></html>`);
}

export function phpRenamed(): Buffer {
  return Buffer.from("<?php echo 'pwned'; ?>");
}

export async function truncatedJpeg(): Promise<Buffer> {
  const full = await validJpeg(800, 800);
  return full.subarray(0, Math.floor(full.length / 2));
}

export async function tinyJpeg(): Promise<Buffer> {
  return validJpeg(200, 200);
}

export async function extremeAspectJpeg(): Promise<Buffer> {
  return validJpeg(2000, 400);
}

export function oversizedFile(megabytes = 11): Buffer {
  const buffer = Buffer.alloc(megabytes * 1024 * 1024, 0);
  buffer[0] = 0xff;
  buffer[1] = 0xd8;
  buffer[2] = 0xff;
  return buffer;
}
