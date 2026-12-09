import { describe, expect, test } from "bun:test";
import { adminQuery, isIsoDate } from "../lib/admin-query";

describe("adminQuery", () => {
  test("keeps known enum values, trimmed text and the page", () => {
    const result = adminQuery(
      { status: "paid", q: "  ORD-1  ", page: "3", other: "x" },
      { status: ["paid", "shipped"] },
      ["q"],
    );
    expect(result.query).toEqual({ status: "paid", q: "ORD-1", page: "3" });
    expect(result.extra).toEqual({ status: "paid", q: "ORD-1" });
    expect(result.page).toBe(3);
  });

  test("drops unknown enum values and empty text", () => {
    const result = adminQuery({ status: "hacked", q: "   " }, { status: ["paid"] }, ["q"]);
    expect(result.query).toEqual({});
    expect(result.values).toEqual({ status: null, q: null });
    expect(result.page).toBe(1);
  });

  test("caps long text", () => {
    const result = adminQuery({ q: "a".repeat(500) }, {}, ["q"]);
    expect(result.values.q?.length).toBe(120);
  });
});

describe("isIsoDate", () => {
  test("accepts only YYYY-MM-DD dates", () => {
    expect(isIsoDate("2026-12-09")).toBe(true);
    expect(isIsoDate("2026-13-45")).toBe(false);
    expect(isIsoDate("09-12-2026")).toBe(false);
    expect(isIsoDate(null)).toBe(false);
  });
});
