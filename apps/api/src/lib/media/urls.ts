import type { MediaVariant } from "@preloved/shared";
import { getEnv } from "../../config/env";

export function publicMediaUrl(keyPrefix: string, variant: MediaVariant): string {
  const base = getEnv().MEDIA_PUBLIC_BASE_URL.replace(/\/+$/, "");
  const prefix = keyPrefix.replace(/^\/+|\/+$/g, "");
  return `${base}/${prefix}/${variant}.webp`;
}

export function avatarKeyPrefix(userId: string, mediaId: string): string {
  return `avatars/${userId}/${mediaId}`;
}

export function avatarUrl(
  userId: string,
  mediaId: string | null,
  variant: MediaVariant = "thumb",
): string | null {
  return mediaId ? publicMediaUrl(avatarKeyPrefix(userId, mediaId), variant) : null;
}

export function categoryImageKeyPrefix(categoryId: string, mediaId: string): string {
  return `categories/${categoryId}/${mediaId}`;
}

export function categoryImageUrl(
  categoryId: string,
  mediaId: string | null,
  variant: MediaVariant = "medium",
): string | null {
  return mediaId ? publicMediaUrl(categoryImageKeyPrefix(categoryId, mediaId), variant) : null;
}

export function brandLogoKeyPrefix(brandId: string, mediaId: string): string {
  return `brands/${brandId}/${mediaId}`;
}

export function brandLogoUrl(
  brandId: string,
  mediaId: string | null,
  variant: MediaVariant = "thumb",
): string | null {
  return mediaId ? publicMediaUrl(brandLogoKeyPrefix(brandId, mediaId), variant) : null;
}

export function heroImageKeyPrefix(slideId: string, mediaId: string): string {
  return `hero/${slideId}/${mediaId}`;
}

export function heroImageUrl(slideId: string, mediaId: string | null, variant: MediaVariant): string | null {
  return mediaId ? publicMediaUrl(heroImageKeyPrefix(slideId, mediaId), variant) : null;
}

export function welcomeImageKeyPrefix(mediaId: string): string {
  return `site/welcome/${mediaId}`;
}

export function welcomeImageUrl(mediaId: string | null, variant: MediaVariant): string | null {
  return mediaId ? publicMediaUrl(welcomeImageKeyPrefix(mediaId), variant) : null;
}

export function privateMediaUrl(mediaId: string, variant: MediaVariant): string {
  const base = getEnv().API_URL.replace(/\/+$/, "");
  return `${base}/api/v1/media/private/${mediaId}/${variant}`;
}
