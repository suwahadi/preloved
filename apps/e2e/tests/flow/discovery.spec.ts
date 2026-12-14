import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { admin } from "../../support/config";
import { pngFixture } from "../../support/fixtures";
import { apiCall, loginViaApi } from "../../support/session";
import { confirmDialog, expectToast, waitForContent } from "../../support/ui";

const shotDir = join(import.meta.dirname, "../../screenshots/discovery");
const phone = { width: 360, height: 780 };
const desktop = { width: 1280, height: 900 };

type Brand = { id: string; name: string; slug: string };

async function shot(page: Page, name: string): Promise<void> {
  mkdirSync(shotDir, { recursive: true });
  await page.screenshot({ path: join(shotDir, `${name}.png`), fullPage: true });
}

async function overflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

async function popularBrands(page: Page): Promise<Brand[]> {
  const result = await apiCall<{ data: Brand[] }>(page.request, "GET", "/brands?sort=popular&limit=10");
  return result.data;
}

test("beranda: kartu kategori dengan nama di atas foto dan pill Brand populer", async ({ page }) => {
  const brands = await popularBrands(page);
  expect(brands.length).toBeGreaterThan(0);
  expect(brands.length).toBeLessThanOrEqual(10);
  expect(brands.some((brand) => brand.name === "Unbranded")).toBe(false);

  for (const viewport of [phone, desktop]) {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await waitForContent(page);
    const categories = page.locator("[data-category-cards]");
    await expect(categories.getByRole("heading", { name: "Jelajahi kategori" })).toBeVisible();
    const cards = categories.getByRole("listitem");
    expect(await cards.count()).toBeGreaterThan(0);
    const firstLink = cards.first().getByRole("link");
    await expect(firstLink).toHaveAttribute("href", /^\/categories\//);
    const box = await firstLink.boundingBox();
    expect(box).not.toBeNull();
    if (box) expect(Math.abs(box.width / box.height - 9 / 4)).toBeLessThan(0.03);
    const columns = await categories
      .locator("ul")
      .evaluate((list) => getComputedStyle(list).gridTemplateColumns.split(" ").length);
    expect(columns).toBe(viewport === phone ? 2 : 4);

    const section = page.locator("[data-popular-brands]");
    await expect(section.getByRole("heading", { name: "Brand populer" })).toBeVisible();
    await expect(section.getByRole("link", { name: "Lihat semua brand" })).toHaveAttribute("href", "/brands");
    const pills = section.getByRole("listitem");
    await expect(pills).toHaveCount(brands.length);
    for (const [index, brand] of brands.entries()) {
      const link = pills.nth(index).getByRole("link");
      await expect(link).toHaveAccessibleName(brand.name);
      await expect(link.locator("[data-brand-name]")).toHaveText(brand.name);
      await expect(link).toHaveAttribute("href", `/brands/${brand.slug}`);
      await expect(link.locator("[data-brand-logo]")).toBeVisible();
    }
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await categories.scrollIntoViewIfNeeded();
    await shot(page, viewport === phone ? "01-beranda-mobile" : "02-beranda-desktop");
  }

  await page.setViewportSize(phone);
  await page.goto("/");
  await waitForContent(page);
  await page.locator("[data-popular-brands]").getByRole("link", { name: brands[0]?.name }).click();
  await expect(page).toHaveURL(`/brands/${brands[0]?.slug}`);
});

test("halaman Semua brand: daftar A-Z, cari, dan kosong", async ({ page }) => {
  await page.setViewportSize(phone);
  await page.goto("/");
  await waitForContent(page);
  await page.getByRole("link", { name: "Lihat semua brand" }).click();
  await expect(page).toHaveURL("/brands");
  await expect(page.getByRole("heading", { level: 1, name: "Semua brand" })).toBeVisible();
  const pills = page.locator("main ul li a[href^='/brands/']");
  const names = await pills.locator("[data-brand-name]").allTextContents();
  expect(names.length).toBeGreaterThan(1);
  expect(names).toContain("Unbranded");
  const sorted = [...names].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
  expect(names.map((name) => name.toLowerCase())).toEqual(sorted.map((name) => name.toLowerCase()));
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await shot(page, "03-semua-brand-mobile");

  const target = names.find((name) => name !== "Unbranded") ?? names[0] ?? "";
  await page.getByRole("searchbox", { name: "Cari brand" }).fill(target);
  await page.getByRole("button", { name: "Cari", exact: true }).click();
  await expect(page).toHaveURL(
    new RegExp(`/brands\\?q=${encodeURIComponent(target).replace(/%20/g, "\\+")}`),
  );
  await expect(pills.first().locator("[data-brand-name]")).toHaveText(target);

  await page.goto("/brands?q=zzzz-tidak-ada");
  await expect(page.getByText("Brand tidak ditemukan.")).toBeVisible();
  await expect(pills).toHaveCount(0);
});

test("halaman cari: kategori dan brand tampil di bawah Filter hanya saat belum mencari", async ({ page }) => {
  await page.setViewportSize(phone);
  await page.goto("/search");
  await waitForContent(page);
  const discovery = page.locator("[data-search-discovery]");
  await expect(discovery).toBeVisible();
  await expect(discovery.locator("[data-category-cards]")).toBeVisible();
  await expect(discovery.locator("[data-popular-brands]")).toBeVisible();
  const filterBox = await page.getByRole("button", { name: /^Filter/ }).boundingBox();
  const discoveryBox = await discovery.boundingBox();
  const firstProduct = await page.locator("li[data-list-index='0']").boundingBox();
  expect(filterBox && discoveryBox && firstProduct).toBeTruthy();
  if (filterBox && discoveryBox && firstProduct) {
    expect(discoveryBox.y).toBeGreaterThanOrEqual(filterBox.y + filterBox.height);
    expect(firstProduct.y).toBeGreaterThanOrEqual(discoveryBox.y + discoveryBox.height);
  }
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await shot(page, "04-cari-mobile");

  await page.goto("/search?sort=price_asc");
  await expect(discovery).toBeVisible();

  await page.setViewportSize(desktop);
  await page.goto("/search");
  await expect(discovery).toBeVisible();
  await shot(page, "05-cari-desktop");

  for (const path of ["/search?q=kemeja", "/search?condition=very_good", "/search?page=2"]) {
    await page.goto(path);
    await waitForContent(page);
    await expect(discovery).toHaveCount(0);
  }
});

async function expectLoadedLogo(scope: Locator): Promise<string> {
  const image = scope.locator("[data-brand-logo='image'] img");
  await expect(image).toHaveAttribute("src", /\/brands\/.+\/thumb\.webp$/);
  await expect
    .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
    .toBeGreaterThan(0);
  return (await image.getAttribute("src")) ?? "";
}

test("logo brand: logo seed tampil, admin ganti, tampil di pill dan header, lalu hapus kembali ke inisial", async ({
  page,
  context,
  browser,
}) => {
  const [top, other] = await popularBrands(page);
  if (!top || !other) throw new Error("brand populer kurang dari 2");
  await page.setViewportSize(desktop);
  await loginViaApi(context, admin.email, admin.password);
  await page.goto(`/admin/brands?status=active&q=${encodeURIComponent(top.name)}`);
  await waitForContent(page);
  const field = page.getByRole("group", { name: `Logo ${top.name}` });
  const seedSrc = await expectLoadedLogo(field);
  await expect(field.getByRole("button", { name: "Ganti logo" })).toBeVisible();
  await field.locator("input[type=file]").setInputFiles({
    name: "logo.png",
    mimeType: "image/png",
    buffer: await pngFixture(browser, top.name, 30, { width: 600, height: 600 }),
  });
  await expectToast(page, "Logo disimpan.");
  await expect(field.locator("[data-brand-logo='image'] img")).not.toHaveAttribute("src", seedSrc);
  const logoSrc = await expectLoadedLogo(field);
  await shot(page, "06-admin-logo-brand");

  await page.goto("/");
  await waitForContent(page);
  const pills = page.locator("[data-popular-brands]");
  const topPill = pills.getByRole("link", { name: top.name });
  expect(await expectLoadedLogo(topPill)).toBe(logoSrc);
  await expectLoadedLogo(pills.getByRole("link", { name: other.name }));
  await pills.scrollIntoViewIfNeeded();
  await shot(page, "07-pill-logo");

  await page.goto(`/brands/${top.slug}`);
  await waitForContent(page);
  const header = page.locator("[data-brand-header]");
  await expect(header.getByRole("heading", { level: 1, name: top.name })).toBeVisible();
  expect(await expectLoadedLogo(header)).toBe(logoSrc);
  await page.goto(`/brands/${other.slug}`);
  await expectLoadedLogo(page.locator("[data-brand-header]"));
  await page.goto("/brands/unbranded");
  await expect(page.locator("[data-brand-header] [data-brand-logo='initials']")).toHaveText("U");

  await page.goto(`/admin/brands?status=active&q=${encodeURIComponent(top.name)}`);
  await waitForContent(page);
  await field.getByRole("button", { name: "Hapus logo" }).click();
  await confirmDialog(page, "Hapus logo");
  await expectToast(page, "Logo dihapus.");
  await expect(field.locator("[data-brand-logo='initials']")).toBeVisible();

  await page.goto("/");
  await expect(
    page.locator("[data-popular-brands]").getByRole("link", { name: top.name }).locator("[data-brand-logo]"),
  ).toHaveAttribute("data-brand-logo", "initials");
});
