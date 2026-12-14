"use server";

import { updateTag } from "next/cache";
import { getCurrentUser } from "@/lib/api/server";
import {
  BRANDS_CACHE_TAG,
  CATEGORIES_CACHE_TAG,
  HERO_SLIDES_CACHE_TAG,
  SITE_INFO_CACHE_TAG,
} from "@/lib/cache-tags";

async function refreshTagAsAdmin(tag: string): Promise<void> {
  const me = await getCurrentUser();
  if (me?.user.role !== "admin") return;
  updateTag(tag);
}

export async function refreshCategoryCache(): Promise<void> {
  await refreshTagAsAdmin(CATEGORIES_CACHE_TAG);
}

export async function refreshBrandCache(): Promise<void> {
  await refreshTagAsAdmin(BRANDS_CACHE_TAG);
}

export async function refreshHeroSlidesCache(): Promise<void> {
  await refreshTagAsAdmin(HERO_SLIDES_CACHE_TAG);
}

export async function refreshSiteInfoCache(): Promise<void> {
  await refreshTagAsAdmin(SITE_INFO_CACHE_TAG);
}
