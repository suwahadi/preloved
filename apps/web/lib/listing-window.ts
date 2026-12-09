export const LISTING_WINDOW = 5;
export const MAX_LISTING_PAGES = 50;

export type PageOf<T, M> = { data: T[]; meta: M };
export type PageOutcome<T, M> = { result: PageOf<T, M> } | { error: string };
export type WindowOutcome<T, M> = { result: PageOf<T, M>; firstPage: number } | { error: string };

export function windowPages(page: number, size = LISTING_WINDOW): number[] {
  const last = Math.max(1, Math.min(Math.trunc(page), MAX_LISTING_PAGES));
  const first = Math.max(1, last - size + 1);
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}

export function mergePages<T extends { id: string }, M>(pages: ReadonlyArray<PageOf<T, M>>): PageOf<T, M> {
  const last = pages.at(-1);
  if (!last) throw new Error("mergePages membutuhkan minimal satu halaman.");
  const seen = new Set<string>();
  const data: T[] = [];
  for (const page of pages) {
    for (const item of page.data) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      data.push(item);
    }
  }
  return { data, meta: last.meta };
}

export async function loadPageWindow<T extends { id: string }, M>(
  page: number,
  load: (page: number) => Promise<PageOutcome<T, M>>,
): Promise<WindowOutcome<T, M>> {
  const pages = windowPages(page);
  const outcomes = await Promise.all(pages.map((target) => load(target)));
  const results: Array<PageOf<T, M>> = [];
  for (const outcome of outcomes) {
    if ("error" in outcome) return outcome;
    results.push(outcome.result);
  }
  return { result: mergePages(results), firstPage: pages[0] ?? 1 };
}

export type AccumulatedPages<T> = { key: string; firstPage: number; lastPage: number; items: T[] };

export function accumulatePages<T extends { id: string }>(
  previous: AccumulatedPages<T> | null,
  next: AccumulatedPages<T>,
): AccumulatedPages<T> {
  if (!previous || previous.key !== next.key) return next;
  const appended = next.lastPage === previous.lastPage + 1;
  const refreshed = next.lastPage === previous.lastPage;
  if (!appended && !refreshed) return next;
  if (refreshed && previous.firstPage >= next.firstPage) return next;
  const fresh = new Map(next.items.map((item) => [item.id, item]));
  const items = previous.items.map((item) => fresh.get(item.id) ?? item);
  const seen = new Set(items.map((item) => item.id));
  for (const item of next.items) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      items.push(item);
    }
  }
  return {
    key: next.key,
    firstPage: Math.min(previous.firstPage, next.firstPage),
    lastPage: next.lastPage,
    items,
  };
}

export function pagedHref(path: string, params: Readonly<Record<string, string>>, page: number): string {
  const search = new URLSearchParams(params);
  search.delete("page");
  if (page > 1) search.set("page", String(page));
  const text = search.toString();
  return text ? `${path}?${text}` : path;
}

export function hasMorePages(page: number, totalPages: number): boolean {
  return page < Math.min(totalPages, MAX_LISTING_PAGES);
}
