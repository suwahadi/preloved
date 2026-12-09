export const listingKeys = [
  "q",
  "category",
  "brand",
  "gender",
  "style",
  "size",
  "color",
  "condition",
  "province",
  "city",
  "min_price",
  "max_price",
  "sort",
  "page",
] as const;

export type ListingKey = (typeof listingKeys)[number];
export type ListingQuery = Partial<Record<ListingKey, string>>;
export type RawParams = Record<string, string | string[] | undefined>;

const multiValueKeys = new Set<ListingKey>(["brand", "gender", "style", "size", "color", "condition"]);

function normalizeValue(key: ListingKey, value: string | string[] | undefined): string | undefined {
  if (value === undefined) return undefined;
  const parts = (Array.isArray(value) ? value : [value])
    .flatMap((item) => item.split(","))
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  if (parts.length === 0) return undefined;
  if (multiValueKeys.has(key)) return [...new Set(parts)].join(",").slice(0, 500);
  return (parts[0] ?? "").slice(0, 100);
}

export function parseListingQuery(params: RawParams, fixed: ListingQuery = {}): ListingQuery {
  const query: ListingQuery = {};
  for (const key of listingKeys) {
    const value = normalizeValue(key, params[key]);
    if (value !== undefined) query[key] = value;
  }
  if (query.page && !/^\d{1,2}$/.test(query.page)) delete query.page;
  if (query.page === "1") delete query.page;
  return { ...query, ...fixed };
}

export function listingHref(
  path: string,
  current: ListingQuery,
  changes: Partial<Record<ListingKey, string | null>>,
  omit: readonly ListingKey[] = [],
): string {
  const next: ListingQuery = { ...current };
  for (const key of omit) delete next[key];
  for (const [key, value] of Object.entries(changes) as Array<[ListingKey, string | null]>) {
    if (value === null || value === "") delete next[key];
    else next[key] = value;
  }
  if (!("page" in changes)) delete next.page;
  const search = new URLSearchParams();
  for (const key of listingKeys) {
    const value = next[key];
    if (value) search.set(key, value);
  }
  const text = search.toString();
  return text ? `${path}?${text}` : path;
}

export function toggleValue(current: string | undefined, value: string): string | null {
  const values = new Set((current ?? "").split(",").filter(Boolean));
  if (values.has(value)) values.delete(value);
  else values.add(value);
  return values.size > 0 ? [...values].join(",") : null;
}

export function hasActiveFilters(query: ListingQuery, ignore: readonly ListingKey[] = []): boolean {
  return listingKeys.some((key) => key !== "page" && !ignore.includes(key) && Boolean(query[key]));
}

export function currentPage(query: ListingQuery): number {
  const page = Number(query.page ?? "1");
  return Number.isInteger(page) && page > 0 ? page : 1;
}
