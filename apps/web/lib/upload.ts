import {
  IMAGE_MAX_ASPECT_RATIO,
  IMAGE_MIN_SIDE,
  IMAGE_UPLOAD_MAX_MB,
  IMAGE_UPLOAD_RESIZE_SIDE,
  IMAGE_UPLOAD_TYPES,
} from "@preloved/shared";
import { getCsrfToken } from "./api/client";
import { copy } from "./copy";

export const IMAGE_ACCEPT = IMAGE_UPLOAD_TYPES.join(",");
export const IMAGE_MAX_BYTES = IMAGE_UPLOAD_MAX_MB * 1024 * 1024;
const JPEG_QUALITY = 0.85;

export type FileLike = { name: string; type: string; size: number };

export class ImageFileError extends Error {}

export function fileTypeIssue(file: FileLike): string | null {
  return (IMAGE_UPLOAD_TYPES as readonly string[]).includes(file.type)
    ? null
    : copy.upload.unsupportedType(file.name);
}

export function fileSizeIssue(file: FileLike): string | null {
  if (file.size === 0) return copy.upload.unreadable(file.name);
  return file.size > IMAGE_MAX_BYTES ? copy.upload.tooLarge(file.name, IMAGE_UPLOAD_MAX_MB) : null;
}

export function dimensionIssue(name: string, width: number, height: number): string | null {
  if (width < IMAGE_MIN_SIDE || height < IMAGE_MIN_SIDE) return copy.upload.tooSmall(name, IMAGE_MIN_SIDE);
  if (Math.max(width, height) / Math.min(width, height) > IMAGE_MAX_ASPECT_RATIO) {
    return copy.upload.badRatio(name, IMAGE_MAX_ASPECT_RATIO);
  }
  return null;
}

export function fittedSize(width: number, height: number, maxSide = IMAGE_UPLOAD_RESIZE_SIDE) {
  const longest = Math.max(width, height);
  if (longest <= maxSide) return { width, height, resized: false };
  const scale = maxSide / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    resized: true,
  };
}

export function jpegFileName(name: string): string {
  const base = name.replace(/\.[^./\\]+$/, "");
  return `${base || "foto"}.jpg`;
}

export function splitByRoom<T>(files: T[], room: number): { accepted: T[]; skipped: number } {
  const limit = Math.max(0, room);
  return { accepted: files.slice(0, limit), skipped: Math.max(0, files.length - limit) };
}

function canvasBlob(bitmap: ImageBitmap, width: number, height: number): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) return Promise.resolve(null);
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, width, height);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY));
}

export async function prepareImage(file: File): Promise<File> {
  const typeIssue = fileTypeIssue(file);
  if (typeIssue) throw new ImageFileError(typeIssue);
  if (file.size === 0) throw new ImageFileError(copy.upload.unreadable(file.name));
  if (typeof createImageBitmap === "undefined") {
    const sizeIssue = fileSizeIssue(file);
    if (sizeIssue) throw new ImageFileError(sizeIssue);
    return file;
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new ImageFileError(copy.upload.unreadable(file.name));
  }
  try {
    const issue = dimensionIssue(file.name, bitmap.width, bitmap.height);
    if (issue) throw new ImageFileError(issue);
    const target = fittedSize(bitmap.width, bitmap.height);
    let result: File = file;
    if (target.resized || file.size > IMAGE_MAX_BYTES) {
      const blob = await canvasBlob(bitmap, target.width, target.height);
      if (blob)
        result = new File([blob], jpegFileName(file.name), { type: "image/jpeg", lastModified: Date.now() });
    }
    const sizeIssue = fileSizeIssue(result);
    if (sizeIssue) throw new ImageFileError(copy.upload.tooLarge(file.name, IMAGE_UPLOAD_MAX_MB));
    return result;
  } finally {
    bitmap.close();
  }
}

export type UploadProgressHandler = (percent: number) => void;

function responseHeaders(raw: string): Headers {
  const headers = new Headers();
  for (const line of raw.trim().split(/[\r\n]+/)) {
    const index = line.indexOf(":");
    if (index > 0) headers.append(line.slice(0, index).trim(), line.slice(index + 1).trim());
  }
  return headers;
}

export function progressFetch(onProgress: UploadProgressHandler): typeof fetch {
  const run = async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const method = (init.method ?? "GET").toUpperCase();
    const headers = new Headers(init.headers);
    if (method !== "GET" && method !== "HEAD" && !headers.has("x-csrf-token")) {
      headers.set("x-csrf-token", await getCsrfToken());
    }
    return new Promise<Response>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(method, url);
      xhr.withCredentials = true;
      headers.forEach((value, key) => {
        xhr.setRequestHeader(key, value);
      });
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
        }
      };
      xhr.upload.onload = () => onProgress(100);
      xhr.onload = () => {
        onProgress(100);
        const body = xhr.status === 204 || xhr.status === 304 ? null : xhr.responseText;
        resolve(
          new Response(body, { status: xhr.status, headers: responseHeaders(xhr.getAllResponseHeaders()) }),
        );
      };
      xhr.onerror = () => reject(new TypeError("Network request failed"));
      xhr.onabort = () => reject(new DOMException("Aborted", "AbortError"));
      init.signal?.addEventListener("abort", () => xhr.abort());
      xhr.send((init.body as XMLHttpRequestBodyInit | null | undefined) ?? null);
    });
  };
  return Object.assign(run, { preconnect: fetch.preconnect });
}
