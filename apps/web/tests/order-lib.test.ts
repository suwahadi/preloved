import { describe, expect, test } from "bun:test";
import { parseOrderFilters } from "../lib/order-filters";
import { snapScriptUrl } from "../lib/snap";

describe("parseOrderFilters", () => {
  test("keeps known statuses and positive pages", () => {
    expect(parseOrderFilters({ status: "paid", page: "2" })).toEqual({ status: "paid", page: 2 });
    expect(parseOrderFilters({ status: ["shipped", "paid"] })).toEqual({ status: "shipped", page: 1 });
  });

  test("drops unknown statuses and invalid pages", () => {
    expect(parseOrderFilters({ status: "hacked", page: "-3" })).toEqual({ status: null, page: 1 });
    expect(parseOrderFilters({ page: "abc" })).toEqual({ status: null, page: 1 });
    expect(parseOrderFilters({ page: "2.7" })).toEqual({ status: null, page: 2 });
  });
});

describe("snapScriptUrl", () => {
  test("switches between sandbox and production", () => {
    expect(snapScriptUrl(false)).toBe("https://app.sandbox.midtrans.com/snap/snap.js");
    expect(snapScriptUrl(true)).toBe("https://app.midtrans.com/snap/snap.js");
  });
});
