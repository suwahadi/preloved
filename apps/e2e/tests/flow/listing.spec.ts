import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";

const shotDir = join(import.meta.dirname, "../../screenshots/listing");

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

const cards = (page: Page) => page.locator("li[data-grid-index]");

test.describe.configure({ mode: "serial" });

test("Muat lagi menambah produk tanpa reload dan memperbarui URL", async ({ page }) => {
  await page.goto("/search");
  await expect(cards(page)).toHaveCount(30);
  await markDocument(page);
  const loadMore = page.getByRole("link", { name: "Muat lagi" });
  await expect(loadMore).toHaveAttribute("href", "/search?page=2");

  await loadMore.click();
  await expect(page).toHaveURL("/search?page=2");
  await expect(cards(page)).toHaveCount(60);
  await expectSameDocument(page);
  await expect(page.locator('li[data-grid-index="30"] a[href]').first()).toBeFocused();
  await expect(page.getByText(/^Menampilkan 60 dari .+ produk$/)).toBeVisible();
  await page.getByRole("link", { name: "Muat lagi" }).scrollIntoViewIfNeeded();
  await shot(page, "01-muat-lagi");

  await page.reload();
  await expect(cards(page)).toHaveCount(60);
  await expect(page.locator('li[data-grid-index="0"]')).toHaveCount(1);
});

test("halaman jauh menampilkan jendela lima halaman dan tautan produk sebelumnya", async ({ page }) => {
  await page.goto("/search?page=6");
  await expect(page.locator('li[data-grid-index="30"]')).toHaveCount(1);
  await expect(page.locator('li[data-grid-index="0"]')).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Tampilkan produk sebelumnya" })).toHaveAttribute(
    "href",
    "/search",
  );
});

test("filter dan urutan berjalan tanpa reload", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/search");
  await markDocument(page);
  const before = await page
    .getByRole("status")
    .filter({ hasText: /produk/ })
    .first()
    .textContent();

  const filters = page.getByRole("form", { name: "Filter" });
  await filters.getByRole("group", { name: "Kondisi" }).getByRole("checkbox").first().check();
  await filters.getByRole("button", { name: "Terapkan" }).click();
  await expect(page).toHaveURL(/\/search\?condition=/);
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: /produk/ })
      .first(),
  ).not.toHaveText(before ?? "");
  await expectSameDocument(page);
  await expect(filters.getByRole("group", { name: "Kondisi" }).getByRole("checkbox").first()).toBeChecked();

  await page.getByLabel("Urutkan").selectOption("price_asc");
  await expect(page).toHaveURL(/sort=price_asc/);
  await expect(page).toHaveURL(/condition=/);
  await expectSameDocument(page);

  await filters.getByRole("link", { name: "Hapus semua filter" }).click();
  await expect(page).toHaveURL("/search");
  await expect(
    filters.getByRole("group", { name: "Kondisi" }).getByRole("checkbox").first(),
  ).not.toBeChecked();
  await expectSameDocument(page);
});

test("skeleton grid muncul hanya saat hasil lambat", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/search");
  await page.route(
    (url) => url.pathname === "/search" && url.searchParams.get("sort") === "price_desc",
    async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue();
    },
  );
  await page.getByLabel("Urutkan").selectOption("price_desc");
  const skeleton = page.getByRole("status").filter({ hasText: "Memperbarui hasil..." });
  await expect(skeleton).toBeAttached();
  await expect
    .poll(async () =>
      Number(
        await skeleton.evaluate((element) => getComputedStyle(element.parentElement as Element).opacity),
      ),
    )
    .toBeGreaterThan(0.9);
  await shot(page, "02-skeleton-grid");
  await expect(page).toHaveURL(/sort=price_desc/);
  await expect(skeleton).toHaveCount(0);
  await page.unrouteAll({ behavior: "ignoreErrors" });
});
