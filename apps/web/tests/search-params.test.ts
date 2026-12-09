import { describe, expect, test } from "bun:test";
import { pageParam } from "../lib/search-params";

describe("pageParam", () => {
  test("accepts positive integer pages", () => {
    expect(pageParam("3")).toBe(3);
    expect(pageParam(["4", "9"])).toBe(4);
  });

  test("falls back to the first page", () => {
    expect(pageParam(undefined)).toBe(1);
    expect(pageParam("0")).toBe(1);
    expect(pageParam("-2")).toBe(1);
    expect(pageParam("1.5")).toBe(1);
    expect(pageParam("abc")).toBe(1);
    expect(pageParam("20000")).toBe(1);
  });
});
