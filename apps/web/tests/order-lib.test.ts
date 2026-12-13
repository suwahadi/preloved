import { describe, expect, test } from "bun:test";
import { parseOrderFilters } from "../lib/order-filters";
import { snapScriptUrl } from "../lib/snap";

describe("parseOrderFilters", () => {
  test("keeps known status groups and positive pages", () => {
    expect(parseOrderFilters({ group: "in_progress", page: "2" })).toEqual({ group: "in_progress", page: 2 });
    expect(parseOrderFilters({ group: ["cancelled", "completed"] })).toEqual({ group: "cancelled", page: 1 });
  });

  test("drops unknown groups, single statuses, and invalid pages", () => {
    expect(parseOrderFilters({ group: "hacked", page: "-3" })).toEqual({ group: null, page: 1 });
    expect(parseOrderFilters({ status: "paid" })).toEqual({ group: null, page: 1 });
    expect(parseOrderFilters({ page: "abc" })).toEqual({ group: null, page: 1 });
    expect(parseOrderFilters({ page: "2.7" })).toEqual({ group: null, page: 2 });
  });
});

describe("snapScriptUrl", () => {
  test("switches between sandbox and production", () => {
    expect(snapScriptUrl(false)).toBe("https://app.sandbox.midtrans.com/snap/snap.js");
    expect(snapScriptUrl(true)).toBe("https://app.midtrans.com/snap/snap.js");
  });
});
