export type RecentProduct = {
  id: string;
  slug: string;
  title: string;
  price: number;
  thumb: string | null;
  width: number | null;
  height: number | null;
};

const STORAGE_KEY = "preloved:recently-viewed";
const MAX_ITEMS = 20;

function isRecentProduct(value: unknown): value is RecentProduct {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    typeof item.slug === "string" &&
    typeof item.title === "string" &&
    typeof item.price === "number"
  );
}

export function readRecentlyViewed(): RecentProduct[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(isRecentProduct).slice(0, MAX_ITEMS) : [];
  } catch {
    return [];
  }
}

export function rememberProduct(product: RecentProduct): void {
  if (typeof window === "undefined") return;
  try {
    const items = readRecentlyViewed().filter((item) => item.id !== product.id);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([product, ...items].slice(0, MAX_ITEMS)));
  } catch {
    return;
  }
}

export function clearRecentlyViewed(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    return;
  }
}
