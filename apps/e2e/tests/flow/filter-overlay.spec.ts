import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";

const shotDir = join(import.meta.dirname, "../../screenshots/filter-overlay");

async function shot(page: Page, name: string): Promise<void> {
  mkdirSync(shotDir, { recursive: true });
  await page.screenshot({ path: join(shotDir, `${name}.png`) });
}

async function markDocument(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.documentElement.dataset.e2eMarker = "same-document";
  });
}

async function expectSameDocument(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.dataset.e2eMarker)).toBe("same-document");
}

const overlay = (page: Page) => page.getByRole("dialog", { name: "Filter" });
const row = (page: Page, title: string) =>
  overlay(page)
    .getByRole("region", { name: "Filter" })
    .getByRole("button", { name: new RegExp(`^${title}`) });

async function settled(page: Page): Promise<void> {
  await page.waitForTimeout(350);
}

test.describe.configure({ mode: "serial" });

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
});

test("overlay filter mobile memilih brand dan urutan, lalu menerapkan saat Lihat item", async ({ page }) => {
  await page.goto("/search");
  await markDocument(page);
  await expect(page.getByRole("form", { name: "Filter" })).toBeHidden();

  await page.getByRole("button", { name: /^Filter/ }).click();
  const dialog = overlay(page);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Tutup filter" })).toBeVisible();
  for (const title of [
    "Urutkan",
    "Kategori",
    "Ukuran",
    "Brand",
    "Gender",
    "Warna",
    "Style",
    "Kondisi",
    "Harga",
  ]) {
    await expect(row(page, title)).toBeVisible();
  }
  await expect(row(page, "Urutkan")).toContainText("Terbaru");
  await expect(row(page, "Brand")).toContainText("Semua");
  await expect(dialog.getByText(/\(\d+\)/)).toHaveCount(0);
  await settled(page);
  await shot(page, "01-overlay");

  await row(page, "Brand").click();
  const brand = dialog.getByRole("region", { name: "Brand" });
  await expect(brand.getByRole("button", { name: "Kembali ke filter" })).toBeFocused();
  const search = brand.getByRole("searchbox", { name: "Cari brand" });
  await expect(search).toBeVisible();
  const firstLabel = ((await brand.locator("li").first().textContent()) ?? "").trim();
  expect(firstLabel.length).toBeGreaterThan(0);
  await search.fill(firstLabel.slice(0, 3));
  await expect(brand.locator("li").first()).toContainText(firstLabel.slice(0, 3));
  await search.fill("");
  await brand.getByRole("checkbox", { name: firstLabel, exact: true }).check();
  await settled(page);
  await shot(page, "02-brand");
  await brand.getByRole("button", { name: "Kembali ke filter" }).click();
  await expect(row(page, "Brand")).toContainText(firstLabel);
  await expect(row(page, "Brand")).toBeFocused();

  await row(page, "Urutkan").click();
  const sort = dialog.getByRole("region", { name: "Urutkan" });
  await sort.getByText("Harga terendah", { exact: true }).click();
  await expect(row(page, "Urutkan")).toContainText("Harga terendah");
  await expect(page).toHaveURL("/search");

  await dialog.getByRole("button", { name: "Lihat item" }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/sort=price_asc/);
  await expect(page).toHaveURL(/brand=/);
  await expectSameDocument(page);
  expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe("");
  await expect(page.getByRole("button", { name: "Filter (1)" })).toBeVisible();
  await shot(page, "03-hasil");
});

test("tutup overlay membuang pilihan dan Esc kembali dari halaman detail", async ({ page }) => {
  await page.goto("/search?condition=very_good");
  await markDocument(page);
  await page.getByRole("button", { name: /^Filter/ }).click();
  const dialog = overlay(page);
  await expect(row(page, "Kondisi")).not.toContainText("Semua");

  await row(page, "Kondisi").click();
  const condition = dialog.getByRole("region", { name: "Kondisi" });
  await expect(condition.getByRole("searchbox")).toHaveCount(0);
  await condition.getByRole("button", { name: "Reset" }).click();
  await page.keyboard.press("Escape");
  await expect(row(page, "Kondisi")).toContainText("Semua");
  await expect(dialog).toBeVisible();

  await row(page, "Harga").click();
  const price = dialog.getByRole("region", { name: "Harga" });
  await price.getByLabel("Harga min.").fill("50000");
  await price.getByRole("button", { name: "Kembali ke filter" }).click();
  await expect(row(page, "Harga")).toContainText("Mulai Rp50.000");

  await dialog.getByRole("button", { name: "Tutup filter" }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL("/search?condition=very_good");

  await page.getByRole("button", { name: /^Filter/ }).click();
  await expect(row(page, "Kondisi")).not.toContainText("Semua");
  await expect(row(page, "Harga")).toContainText("Semua");
  await dialog.getByRole("button", { name: "Reset" }).first().click();
  await expect(row(page, "Kondisi")).toContainText("Semua");
  await dialog.getByRole("button", { name: "Lihat item" }).click();
  await expect(page).toHaveURL("/search");
  await expectSameDocument(page);
});
