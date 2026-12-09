import { describe, expect, test } from "bun:test";
import {
  emailSchema,
  formatRupiah,
  formatShortDateTimeWib,
  normalizeIndonesianPhone,
  normalizeKeyword,
  phoneSchema,
  safeNextPath,
  slugify,
  startOfWibDay,
  toWibIso,
  wibDayKey,
} from "../src";

describe("safeNextPath", () => {
  test("keeps internal paths with query", () => {
    expect(safeNextPath("/checkout?product=abc")).toBe("/checkout?product=abc");
  });

  test("rejects external, protocol-relative, backslash, control, and long values", () => {
    expect(safeNextPath("https://evil.example")).toBe("/");
    expect(safeNextPath("//evil.example")).toBe("/");
    expect(safeNextPath("/\\evil.example")).toBe("/");
    expect(safeNextPath("/a\nb")).toBe("/");
    expect(safeNextPath(`/${"a".repeat(300)}`)).toBe("/");
    expect(safeNextPath(undefined, "")).toBe("");
  });
});

describe("toWibIso", () => {
  test("serializes UTC instant with +07:00 offset", () => {
    expect(toWibIso(new Date("2026-12-08T17:46:00Z"))).toBe("2026-12-09T00:46:00+07:00");
  });

  test("handles day rollover and string input", () => {
    expect(toWibIso("2026-12-31T18:00:05.123Z")).toBe("2027-01-01T01:00:05+07:00");
  });

  test("rejects invalid dates", () => {
    expect(() => toWibIso("not-a-date")).toThrow();
  });
});

describe("WIB day helpers", () => {
  test("computes start of WIB day", () => {
    const start = startOfWibDay(new Date("2026-12-08T18:30:00Z"));
    expect(start.toISOString()).toBe("2026-12-08T17:00:00.000Z");
    expect(wibDayKey(new Date("2026-12-08T18:30:00Z"))).toBe("2026-12-09");
  });
});

describe("formatRupiah", () => {
  test("formats without space and decimals", () => {
    expect(formatRupiah(285000)).toBe("Rp285.000");
    expect(formatRupiah(0)).toBe("Rp0");
  });
});

describe("formatShortDateTimeWib", () => {
  test("formats a compact WIB date and time", () => {
    expect(formatShortDateTimeWib("2026-12-09T11:42:00Z")).toBe("9 Des 2026 18.42 WIB");
  });
});

describe("slugify", () => {
  test("lowercases, removes accents, and joins with dashes", () => {
    expect(slugify("Celana Jorts Y2K")).toBe("celana-jorts-y2k");
    expect(slugify("Crème Brûlée -- Édition!")).toBe("creme-brulee-edition");
    expect(slugify("Levi's")).toBe("levis");
  });

  test("respects max length without trailing dash", () => {
    const slug = slugify("a ".repeat(100), 10);
    expect(slug.length).toBeLessThanOrEqual(10);
    expect(slug.endsWith("-")).toBe(false);
  });

  test("normalizes keywords", () => {
    expect(normalizeKeyword("  Réplica   KW ")).toBe("replica kw");
  });
});

describe("validation", () => {
  test("normalizes email", () => {
    expect(emailSchema.parse("  User@Example.COM ")).toBe("user@example.com");
    expect(emailSchema.safeParse("bad").success).toBe(false);
  });

  test("normalizes Indonesian phone numbers", () => {
    expect(normalizeIndonesianPhone("0812-3456-7890")).toBe("+6281234567890");
    expect(phoneSchema.parse("6281234567890")).toBe("+6281234567890");
    expect(phoneSchema.safeParse("021123").success).toBe(false);
  });
});
