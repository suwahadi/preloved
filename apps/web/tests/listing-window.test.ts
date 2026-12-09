import { describe, expect, test } from "bun:test";
import {
  accumulatePages,
  hasMorePages,
  loadPageWindow,
  mergePages,
  type PageOutcome,
  pagedHref,
  windowPages,
} from "../lib/listing-window";

type Item = { id: string; label?: string };
type Meta = { page: number; total_pages: number };

function page(number: number, ids: string[]): { data: Item[]; meta: Meta } {
  return { data: ids.map((id) => ({ id })), meta: { page: number, total_pages: 9 } };
}

describe("windowPages", () => {
  test("returns at most five pages ending at the requested page", () => {
    expect(windowPages(1)).toEqual([1]);
    expect(windowPages(3)).toEqual([1, 2, 3]);
    expect(windowPages(8)).toEqual([4, 5, 6, 7, 8]);
  });

  test("clamps invalid and very large pages", () => {
    expect(windowPages(0)).toEqual([1]);
    expect(windowPages(99)).toEqual([46, 47, 48, 49, 50]);
  });
});

describe("mergePages", () => {
  test("keeps order, removes duplicates, and uses the last meta", () => {
    const merged = mergePages([page(1, ["a", "b"]), page(2, ["b", "c"])]);
    expect(merged.data.map((item) => item.id)).toEqual(["a", "b", "c"]);
    expect(merged.meta.page).toBe(2);
  });
});

describe("loadPageWindow", () => {
  test("loads every page of the window in parallel", async () => {
    const requested: number[] = [];
    const outcome = await loadPageWindow<Item, Meta>(3, async (target) => {
      requested.push(target);
      return { result: page(target, [`p${target}`]) };
    });
    expect(requested.sort()).toEqual([1, 2, 3]);
    expect(outcome).toEqual({
      result: { data: [{ id: "p1" }, { id: "p2" }, { id: "p3" }], meta: { page: 3, total_pages: 9 } },
      firstPage: 1,
    });
  });

  test("returns the first error", async () => {
    const outcome = await loadPageWindow<Item, Meta>(
      2,
      async (target): Promise<PageOutcome<Item, Meta>> =>
        target === 2 ? { error: "Filter tidak valid." } : { result: page(target, ["a"]) },
    );
    expect(outcome).toEqual({ error: "Filter tidak valid." });
  });
});

describe("accumulatePages", () => {
  const start = { key: "/search", firstPage: 1, lastPage: 1, items: [{ id: "a" }, { id: "b" }] };

  test("appends the next page without dropping earlier items", () => {
    const next = accumulatePages(start, {
      key: "/search",
      firstPage: 1,
      lastPage: 2,
      items: [{ id: "a" }, { id: "b" }, { id: "c" }],
    });
    expect(next.items.map((item) => item.id)).toEqual(["a", "b", "c"]);
    expect(next.lastPage).toBe(2);
  });

  test("keeps items above a shifted window", () => {
    const loaded = { key: "/search", firstPage: 1, lastPage: 5, items: [{ id: "a" }, { id: "e" }] };
    const next = accumulatePages(loaded, {
      key: "/search",
      firstPage: 2,
      lastPage: 6,
      items: [{ id: "e", label: "baru" }, { id: "f" }],
    });
    expect(next.items).toEqual([{ id: "a" }, { id: "e", label: "baru" }, { id: "f" }]);
    expect(next.firstPage).toBe(1);
  });

  test("resets when the filter changes or the page jumps", () => {
    const filtered = { key: "/search?size=m", firstPage: 1, lastPage: 1, items: [{ id: "x" }] };
    expect(accumulatePages(start, filtered)).toEqual(filtered);
    const jumped = { key: "/search", firstPage: 4, lastPage: 8, items: [{ id: "y" }] };
    expect(accumulatePages(start, jumped)).toEqual(jumped);
  });

  test("replaces the list on a refresh of the same window", () => {
    const refreshed = { key: "/search", firstPage: 1, lastPage: 1, items: [{ id: "b" }] };
    expect(accumulatePages(start, refreshed)).toEqual(refreshed);
  });
});

describe("pagedHref", () => {
  test("keeps filters and drops page 1", () => {
    expect(pagedHref("/inbox", {}, 1)).toBe("/inbox");
    expect(pagedHref("/inbox", { role: "buying" }, 1)).toBe("/inbox?role=buying");
    expect(pagedHref("/account/orders", { status: "paid", page: "4" }, 3)).toBe(
      "/account/orders?status=paid&page=3",
    );
  });
});

describe("hasMorePages", () => {
  test("stops at the last page and at the page cap", () => {
    expect(hasMorePages(1, 3)).toBe(true);
    expect(hasMorePages(3, 3)).toBe(false);
    expect(hasMorePages(50, 80)).toBe(false);
  });
});
