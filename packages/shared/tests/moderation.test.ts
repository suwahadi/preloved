import { describe, expect, test } from "bun:test";
import { findBlockedKeywords, productSlug, randomBase36 } from "../src";

describe("findBlockedKeywords", () => {
  test("matches whole words, case-insensitive and accent-insensitive", () => {
    const keywords = ["replika", "kw super", "narkoba"];
    expect(findBlockedKeywords("Tas REPLIKA mirip ori", keywords)).toEqual(["replika"]);
    expect(findBlockedKeywords("Sepatu KW   Super murah!", keywords)).toEqual(["kw super"]);
    expect(findBlockedKeywords("Réplika premium", keywords)).toEqual(["replika"]);
    expect(findBlockedKeywords("replikasi data bukan barang", keywords)).toEqual([]);
    expect(findBlockedKeywords("Kemeja flanel original", keywords)).toEqual([]);
  });

  test("ignores empty keywords", () => {
    expect(findBlockedKeywords("apa saja", ["", "   "])).toEqual([]);
  });
});

describe("productSlug", () => {
  test("builds a lowercase ascii slug with suffix", () => {
    expect(productSlug("Celana Jorts Y2K", "a7k2")).toBe("celana-jorts-y2k-a7k2");
    expect(productSlug("Crème Brûlée Top!!", "zz00")).toBe("creme-brulee-top-zz00");
    expect(productSlug("!!!", "abcd")).toBe("produk-abcd");
    expect(productSlug("a".repeat(120), "abcd").length).toBe(85);
  });

  test("random base36 suffix has the requested length", () => {
    expect(randomBase36(4)).toMatch(/^[0-9a-z]{4}$/);
  });
});
