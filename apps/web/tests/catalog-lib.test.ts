import { beforeEach, describe, expect, test } from "bun:test";
import { filterSections, sectionSummary } from "../components/catalog/filter-overlay";
import { slideIndex } from "../components/catalog/product-gallery";
import { brandInitials } from "../lib/brand-initials";
import {
  currentPage,
  hasActiveFilters,
  listingHref,
  parseListingQuery,
  toggleValue,
} from "../lib/listing-query";
import { breadcrumbJsonLd, listingRobots } from "../lib/listing-seo";
import { clearRecentlyViewed, readRecentlyViewed, rememberProduct } from "../lib/recently-viewed";
import { escapeXml, parseSitemapFile, sitemapIndexXml, urlSetXml } from "../lib/sitemap-xml";

describe("filter overlay summaries", () => {
  const [[sort], [price]] = filterSections(null, [], ["newest", "price_asc"]) as [
    [Parameters<typeof sectionSummary>[0]],
    [Parameters<typeof sectionSummary>[0]],
  ];

  test("shows the default sort label until another sort is picked", () => {
    expect(sectionSummary(sort, {}, "newest")).toBe("Terbaru");
    expect(sectionSummary(sort, { sort: "price_asc" }, "newest")).toBe("Harga terendah");
  });

  test("formats price ranges in Rupiah", () => {
    expect(sectionSummary(price, {}, "newest")).toBeNull();
    expect(sectionSummary(price, { min_price: "50000" }, "newest")).toBe("Mulai Rp50.000");
    expect(sectionSummary(price, { max_price: "250000" }, "newest")).toBe("Sampai Rp250.000");
    expect(sectionSummary(price, { min_price: "50000", max_price: "250000" }, "newest")).toBe(
      "Rp50.000 – Rp250.000",
    );
  });
});

describe("slideIndex", () => {
  test("maps the track scroll position to the nearest slide", () => {
    expect(slideIndex(0, 560, 3)).toBe(0);
    expect(slideIndex(560, 560, 3)).toBe(1);
    expect(slideIndex(830, 560, 3)).toBe(1);
    expect(slideIndex(850, 560, 3)).toBe(2);
  });

  test("stays inside the slide range", () => {
    expect(slideIndex(-40, 560, 3)).toBe(0);
    expect(slideIndex(5000, 560, 3)).toBe(2);
    expect(slideIndex(300, 0, 3)).toBe(0);
    expect(slideIndex(300, 560, 0)).toBe(0);
  });
});

describe("parseListingQuery", () => {
  test("keeps known keys, merges multi values, and drops unknown keys", () => {
    const query = parseListingQuery({
      q: "  kemeja  ",
      size: ["m", "l,m"],
      color: "",
      foo: "bar",
      sort: "price_asc",
    });
    expect(query).toEqual({ q: "kemeja", size: "m,l", sort: "price_asc" });
  });

  test("removes page 1 and invalid pages", () => {
    expect(parseListingQuery({ page: "1" }).page).toBeUndefined();
    expect(parseListingQuery({ page: "abc" }).page).toBeUndefined();
    expect(parseListingQuery({ page: "999" }).page).toBeUndefined();
    expect(parseListingQuery({ page: "3" }).page).toBe("3");
  });

  test("applies fixed values over the query string", () => {
    expect(parseListingQuery({ category: "x" }, { category: "atasan" }).category).toBe("atasan");
  });

  test("limits value length", () => {
    expect(parseListingQuery({ q: "a".repeat(300) }).q?.length).toBe(100);
  });
});

describe("listingHref", () => {
  test("resets page on filter change and keeps key order", () => {
    expect(listingHref("/search", { q: "rok", page: "3" }, { size: "s" })).toBe("/search?q=rok&size=s");
  });

  test("keeps page when the page itself changes", () => {
    expect(listingHref("/search", { q: "rok" }, { page: "2" })).toBe("/search?q=rok&page=2");
  });

  test("removes keys with null and omitted keys", () => {
    expect(
      listingHref("/categories/atasan", { category: "atasan", sort: "newest" }, { sort: null }, ["category"]),
    ).toBe("/categories/atasan");
  });
});

describe("listing helpers", () => {
  test("toggleValue adds and removes values", () => {
    expect(toggleValue(undefined, "m")).toBe("m");
    expect(toggleValue("m,l", "m")).toBe("l");
    expect(toggleValue("m", "m")).toBeNull();
  });

  test("hasActiveFilters ignores page and listed keys", () => {
    expect(hasActiveFilters({ page: "2" })).toBe(false);
    expect(hasActiveFilters({ category: "atasan" }, ["category"])).toBe(false);
    expect(hasActiveFilters({ color: "hitam" })).toBe(true);
  });

  test("currentPage defaults to 1", () => {
    expect(currentPage({})).toBe(1);
    expect(currentPage({ page: "4" })).toBe(4);
    expect(currentPage({ page: "0" })).toBe(1);
  });
});

describe("listingRobots", () => {
  test("indexes the clean listing with a self canonical", () => {
    expect(listingRobots("/categories/atasan", { category: "atasan" })).toEqual({
      robots: { index: true, follow: true },
      alternates: { canonical: "/categories/atasan" },
    });
  });

  test("keeps the page number in the canonical", () => {
    expect(listingRobots("/brands/zara", { page: "2" }).alternates?.canonical).toBe("/brands/zara?page=2");
  });

  test("sets noindex,follow for filters and a non-default sort", () => {
    const filtered = listingRobots("/search", { q: "rok", color: "hitam" });
    expect(filtered.robots).toEqual({ index: false, follow: true });
    expect(filtered.alternates?.canonical).toBe("/search");
    expect(listingRobots("/search", { sort: "price_asc" }).robots).toEqual({ index: false, follow: true });
  });

  test("builds breadcrumb JSON-LD with absolute URLs", () => {
    const data = breadcrumbJsonLd("https://preloved.test", [
      { name: "Beranda", path: "/" },
      { name: "Atasan", path: "/categories/atasan" },
    ]);
    expect(data.itemListElement[1]).toEqual({
      "@type": "ListItem",
      position: 2,
      name: "Atasan",
      item: "https://preloved.test/categories/atasan",
    });
  });
});

describe("sitemap xml", () => {
  test("escapes XML characters", () => {
    expect(escapeXml(`a&b<c>"d'`)).toBe("a&amp;b&lt;c&gt;&quot;d&apos;");
  });

  test("builds index and url set documents", () => {
    expect(sitemapIndexXml(["https://x.test/sitemaps/products-1.xml"])).toContain(
      "<sitemap><loc>https://x.test/sitemaps/products-1.xml</loc></sitemap>",
    );
    const urls = urlSetXml([{ loc: "https://x.test/products/a&b", lastmod: "2026-12-09T10:00:00+07:00" }]);
    expect(urls).toContain("<loc>https://x.test/products/a&amp;b</loc>");
    expect(urls).toContain("<lastmod>2026-12-09T10:00:00+07:00</lastmod>");
  });

  test("parses only valid sitemap file names", () => {
    expect(parseSitemapFile("products-2.xml")).toEqual({ type: "products", page: 2 });
    expect(parseSitemapFile("products-0.xml")).toBeNull();
    expect(parseSitemapFile("../etc.xml")).toBeNull();
    expect(parseSitemapFile("products-1.txt")).toBeNull();
  });
});

describe("recently viewed", () => {
  const item = (id: string) => ({
    id,
    slug: `produk-${id}`,
    title: `Produk ${id}`,
    price: 50000,
    thumb: null,
    width: null,
    height: null,
  });

  beforeEach(() => clearRecentlyViewed());

  test("stores newest first without duplicates", () => {
    rememberProduct(item("1"));
    rememberProduct(item("2"));
    rememberProduct(item("1"));
    expect(readRecentlyViewed().map((product) => product.id)).toEqual(["1", "2"]);
  });

  test("keeps at most 20 items", () => {
    for (let index = 0; index < 25; index += 1) rememberProduct(item(String(index)));
    const items = readRecentlyViewed();
    expect(items).toHaveLength(20);
    expect(items[0]?.id).toBe("24");
  });

  test("ignores corrupt storage", () => {
    window.localStorage.setItem("preloved:recently-viewed", "{not json");
    expect(readRecentlyViewed()).toEqual([]);
    window.localStorage.setItem("preloved:recently-viewed", JSON.stringify([{ id: 1 }, item("ok")]));
    expect(readRecentlyViewed().map((product) => product.id)).toEqual(["ok"]);
  });
});

describe("brand initials", () => {
  test("takes the first letter of up to two words", () => {
    expect(brandInitials("Nike")).toBe("N");
    expect(brandInitials("Tommy Hilfiger")).toBe("TH");
    expect(brandInitials("H&M")).toBe("HM");
    expect(brandInitials("Pull&Bear")).toBe("PB");
    expect(brandInitials("Dr. Martens")).toBe("DM");
    expect(brandInitials("The North Face")).toBe("TN");
    expect(brandInitials("stüssy")).toBe("S");
    expect(brandInitials("Roughneck 1991")).toBe("R1");
    expect(brandInitials("  ")).toBe("?");
  });
});
