import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { demo } from "../../support/config";
import { apiCall, loginViaApi } from "../../support/session";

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

const cards = (page: Page) => page.locator("li[data-list-index]");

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
  await expect(page.locator('li[data-list-index="30"] a[href]').first()).toBeFocused();
  await expect(page.getByText(/^Menampilkan 60 dari .+ produk$/)).toBeVisible();
  await page.getByRole("link", { name: "Muat lagi" }).scrollIntoViewIfNeeded();
  await shot(page, "01-muat-lagi");

  await page.reload();
  await expect(cards(page)).toHaveCount(60);
  await expect(page.locator('li[data-list-index="0"]')).toHaveCount(1);
});

test("halaman jauh menampilkan jendela lima halaman dan tautan produk sebelumnya", async ({ page }) => {
  await page.goto("/search?page=6");
  await expect(page.locator('li[data-list-index="30"]')).toHaveCount(1);
  await expect(page.locator('li[data-list-index="0"]')).toHaveCount(0);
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
  const condition = filters
    .locator("details")
    .filter({ has: page.locator("summary", { hasText: "Kondisi" }) });
  await expect(condition).not.toHaveAttribute("open", "");
  await condition.locator("summary").click();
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
  await expect(condition).toHaveAttribute("open", "");

  await page.getByLabel("Urutkan").selectOption("price_asc");
  await expect(page).toHaveURL(/sort=price_asc/);
  await expect(page).toHaveURL(/condition=/);
  await expectSameDocument(page);

  await filters.getByRole("link", { name: "Reset" }).click();
  await expect(page).toHaveURL("/search");
  await expect(condition).not.toHaveAttribute("open", "");
  await expect(filters.locator('input[name="condition"]:checked')).toHaveCount(0);
  await expectSameDocument(page);
});

test("inbox memakai Muat lagi tanpa reload", async ({ page, context }) => {
  await loginViaApi(context, demo.buyerEmail, demo.password);
  const search = await apiCall<{ data: Array<{ id: string; status: string }> }>(
    context.request,
    "GET",
    "/search?sort=newest&limit=60",
  );
  let created = 0;
  for (const product of search.data.filter((item) => item.status === "active")) {
    if (created >= 25) break;
    const conversation = await apiCall<{ data: { id: string } }>(context.request, "POST", "/conversations", {
      product_id: product.id,
    }).catch(() => null);
    if (!conversation) continue;
    await apiCall(context.request, "POST", `/conversations/${conversation.data.id}/messages`, {
      body: "Halo, apakah produk ini masih tersedia?",
    });
    created += 1;
  }
  expect(created).toBe(25);

  await page.goto("/inbox");
  const rows = page.locator("li[data-list-index]");
  await expect(rows).toHaveCount(20);
  await markDocument(page);
  await page.getByRole("link", { name: "Muat lagi" }).click();
  await expect(page).toHaveURL("/inbox?page=2");
  await expect(rows.nth(20)).toBeAttached();
  expect(await rows.count()).toBeGreaterThan(20);
  await expectSameDocument(page);
  await expect(page.locator('li[data-list-index="20"] a[href]')).toBeFocused();
  await expect(
    page.getByText(/^(Menampilkan \d+ dari \d+ percakapan|Semua percakapan sudah ditampilkan\.)$/),
  ).toBeVisible();
  await shot(page, "03-inbox-muat-lagi");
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
