"use server";

import { updateTag } from "next/cache";
import { getCurrentUser } from "@/lib/api/server";
import { CATEGORIES_CACHE_TAG } from "@/lib/cache-tags";

export async function refreshCategoryCache(): Promise<void> {
  const me = await getCurrentUser();
  if (me?.user.role !== "admin") return;
  updateTag(CATEGORIES_CACHE_TAG);
}
