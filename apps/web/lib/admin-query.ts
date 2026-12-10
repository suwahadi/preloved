import { firstParam, pageParam } from "./search-params";

export type SearchParams = Record<string, string | string[] | undefined>;

export type AdminQuery = {
  query: Record<string, string>;
  page: number;
  values: Record<string, string | null>;
  extra: Record<string, string>;
};

const TEXT_MAX = 120;

export const ALL_FILTER = "all";

export function adminQuery(
  params: SearchParams,
  enums: Record<string, readonly string[]> = {},
  text: readonly string[] = [],
  defaults: Record<string, string> = {},
): AdminQuery {
  const page = pageParam(params.page);
  const query: Record<string, string> = {};
  const values: Record<string, string | null> = {};
  for (const [name, allowed] of Object.entries(enums)) {
    const fallback = defaults[name];
    const value = firstParam(params[name]) ?? fallback;
    if (fallback !== undefined && value === ALL_FILTER) {
      values[name] = ALL_FILTER;
      continue;
    }
    values[name] = value && allowed.includes(value) ? value : (fallback ?? null);
  }
  for (const name of text) {
    const value = firstParam(params[name])?.trim().slice(0, TEXT_MAX) ?? "";
    values[name] = value || null;
  }
  const extra: Record<string, string> = {};
  for (const [name, value] of Object.entries(values)) {
    if (value) extra[name] = value;
  }
  for (const [name, value] of Object.entries(extra)) {
    if (value !== ALL_FILTER || defaults[name] === undefined) query[name] = value;
  }
  if (page > 1) query.page = String(page);
  return { query, page, values, extra };
}

export function isIsoDate(value: string | null): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)));
}
