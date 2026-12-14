import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { admin, demo } from "../../support/config";
import { pngFixture } from "../../support/fixtures";
import { loginViaApi } from "../../support/session";
import { confirmDialog, expectToast, waitForContent } from "../../support/ui";

const shotDir = join(import.meta.dirname, "../../screenshots/home-mobile-dashboard");
const phone = { width: 390, height: 844 };

async function shot(page: Page, name: string, fullPage = true): Promise<void> {
  mkdirSync(shotDir, { recursive: true });
  await page.screenshot({ path: join(shotDir, `${name}.png`), fullPage });
}

async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

test("thumbnail kategori: admin unggah WebP, halaman depan tampil foto, lalu hapus", async ({
  page,
  context,
  browser,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await loginViaApi(context, admin.email, admin.password);
  await page.goto("/");
  await waitForContent(page);
  const seededImage = page.getByRole("link", { name: /^Atasan/ }).locator("img");
  await expect(seededImage).toHaveAttribute("src", /\/categories\/.+\/medium\.webp$/);
  const seededSrc = await seededImage.getAttribute("src");
  await page.goto("/admin/categories");
  await waitForContent(page);

  const row = page.getByRole("listitem").filter({ has: page.getByText("Atasan", { exact: true }) });
  await row.getByRole("button", { name: "Ubah" }).click();
  const field = row.getByRole("group", { name: "Thumbnail halaman depan" });
  await expect(field).toBeVisible();
  await expect(field.getByRole("img", { name: "Thumbnail Atasan" })).toHaveAttribute("src", seededSrc ?? "");

  const input = field.locator("input[type=file]");
  await expect(input).toHaveAttribute("accept", /image\/webp/);
  await input.setInputFiles({
    name: "catatan.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("bukan gambar"),
  });
  await expect(field.getByRole("alert")).toContainText("format tidak didukung");

  await input.setInputFiles({
    name: "atasan.png",
    mimeType: "image/png",
    buffer: await pngFixture(browser, "Atasan", 210, { width: 1200, height: 900 }),
  });
  await expectToast(page, "Thumbnail disimpan.");
  const preview = field.getByRole("img", { name: "Thumbnail Atasan" });
  await expect(preview).toHaveAttribute("src", /\/categories\/.+\/medium\.webp$/);
  await expect(preview).not.toHaveAttribute("src", seededSrc ?? "");
  const uploadedSrc = await preview.getAttribute("src");
  await expect
    .poll(() => preview.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
  await expect(field.getByRole("button", { name: "Ganti gambar" })).toBeVisible();
  await expect(row.locator("img").first()).toBeVisible();
  await shot(page, "admin-category-thumbnail", false);

  await page.goto("/");
  await waitForContent(page);
  const card = page.getByRole("link", { name: /^Atasan/ });
  const cardImage = card.locator("img");
  await expect(cardImage).toHaveAttribute("src", uploadedSrc ?? "");
  await expect
    .poll(() => cardImage.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
  const box = await card.boundingBox();
  expect(box).not.toBeNull();
  if (box) expect(Math.abs(box.width / box.height - 9 / 4)).toBeLessThan(0.03);
  const seededCard = page.getByRole("link", { name: /^Bawahan/ });
  await expect(seededCard.locator("img")).toHaveAttribute("src", /\/categories\/.+\/medium\.webp$/);
  await expect
    .poll(() => seededCard.locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0);
  await expect(seededCard.getByText("Bawahan", { exact: true })).toBeVisible();
  await page.getByRole("heading", { name: "Jelajahi kategori" }).scrollIntoViewIfNeeded();
  await shot(page, "home-category-cards", false);

  await page.goto("/admin/categories");
  await waitForContent(page);
  await row.getByRole("button", { name: "Ubah" }).click();
  await field.getByRole("button", { name: "Hapus thumbnail" }).click();
  await confirmDialog(page, "Hapus thumbnail");
  await expectToast(page, "Thumbnail dihapus.");
  await expect(field.getByText("Belum ada thumbnail")).toBeVisible();

  await page.goto("/");
  await expect(page.getByRole("link", { name: /^Atasan/ }).locator("img")).toHaveCount(0);
});

test("cari mobile: ikon sebelum lonceng membuka baris cari, Esc dan X menutup", async ({ page, context }) => {
  await page.setViewportSize(phone);
  await loginViaApi(context, demo.buyerEmail, demo.password);
  await page.goto("/");
  await waitForContent(page);

  const field = page.locator("#site-search-mobile");
  const toggle = page.getByRole("button", { name: "Buka pencarian" });
  await expect(field).toBeHidden();
  await expect(toggle).toHaveAttribute("aria-expanded", "false");

  const nav = page.getByRole("navigation", { name: "Navigasi utama" });
  const order = await nav.evaluate((element) => {
    const items = Array.from(element.querySelectorAll("a, button")).filter((item) =>
      item.checkVisibility({ visibilityProperty: true }),
    );
    const search = items.findIndex((item) => item.getAttribute("aria-controls") === "mobile-search-panel");
    const bell = items.findIndex((item) => item.getAttribute("href") === "/notifications");
    return { search, bell };
  });
  expect(order.search).toBeGreaterThanOrEqual(0);
  expect(order.search + 1).toBe(order.bell);
  await shot(page, "mobile-search-closed", false);

  await toggle.click();
  const close = page.getByRole("button", { name: "Tutup pencarian" });
  await expect(close).toHaveAttribute("aria-expanded", "true");
  await expect(field).toBeVisible();
  await expect(field).toBeFocused();
  const headerBottom = await page
    .locator("header")
    .first()
    .evaluate((element) => element.getBoundingClientRect().bottom);
  const fieldTop = await field.evaluate((element) => element.getBoundingClientRect().top);
  expect(fieldTop).toBeGreaterThanOrEqual(headerBottom);
  await shot(page, "mobile-search-open", false);

  await page.keyboard.press("Escape");
  await expect(field).toBeHidden();
  await expect(toggle).toBeFocused();

  await toggle.click();
  await close.click();
  await expect(field).toBeHidden();

  await toggle.click();
  await field.fill("kemeja");
  await field.press("Enter");
  await page.waitForURL(/\/search\?q=kemeja/);
  await expect(field).toBeHidden();

  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.getByRole("button", { name: "Buka pencarian" })).toBeHidden();
  await expect(page.locator("#site-search-desktop")).toBeVisible();
});

test("dashboard dan tabel admin: ikon tipis di kotak statistik, tabel jadi kartu di mobile", async ({
  page,
  context,
}) => {
  await page.setViewportSize(phone);
  await loginViaApi(context, admin.email, admin.password);
  await page.goto("/admin");
  await waitForContent(page);

  const stats = page.locator("main dl > div");
  await expect(stats).toHaveCount(16);
  const icons = page.locator("main dl > div svg");
  await expect(icons).toHaveCount(16);
  const opacity = await icons.first().evaluate((element) => getComputedStyle(element).opacity);
  expect(Number(opacity)).toBeLessThanOrEqual(0.15);
  const placement = await stats.first().evaluate((element) => {
    const box = element.getBoundingClientRect();
    const icon = element.querySelector("svg")?.getBoundingClientRect();
    return icon ? { right: box.right - icon.right, bottom: box.bottom - icon.bottom } : null;
  });
  expect(placement).not.toBeNull();
  if (placement) {
    expect(placement.right).toBeLessThan(4);
    expect(placement.bottom).toBeLessThan(4);
  }

  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  const cell = page.locator("main td[data-label]").first();
  await expect(cell).toBeVisible();
  expect(await cell.evaluate((element) => getComputedStyle(element).display)).toBe("grid");
  expect(await cell.evaluate((element) => getComputedStyle(element, "::before").content)).toMatch(/\S/);
  const scrollable = await page
    .locator("main table")
    .evaluateAll((tables) => tables.filter((table) => table.scrollWidth > table.clientWidth + 1).length);
  expect(scrollable).toBe(0);
  await shot(page, "dashboard-mobile");

  await page.setViewportSize({ width: 1280, height: 900 });
  expect(await cell.evaluate((element) => getComputedStyle(element).display)).toBe("table-cell");
  await shot(page, "dashboard-desktop");

  await page.setViewportSize(phone);
  for (const path of ["/admin/legal", "/admin/audit-logs"]) {
    await page.goto(path);
    await waitForContent(page);
    expect(await horizontalOverflow(page), path).toBeLessThanOrEqual(0);
    const table = page.locator("main table").first();
    const viewportWidth = await page.evaluate(() => document.documentElement.clientWidth);
    const tableWidth = await table.evaluate((element) => element.getBoundingClientRect().width);
    expect(tableWidth, path).toBeLessThanOrEqual(viewportWidth);
    const cell = page.locator("main td[data-label]").first();
    expect(await cell.evaluate((element) => getComputedStyle(element).display), path).toBe("grid");
    const label = await cell.getAttribute("data-label");
    expect(label, path).toBeTruthy();
    expect(await cell.evaluate((element) => getComputedStyle(element, "::before").content), path).toContain(
      label ?? "",
    );
  }
  const filterNav = 'main nav[aria-label="Filter"], main nav[aria-label="Status"]';
  const cardPages = [
    { path: "/admin/orders", detail: /\/admin\/orders\/ORD-[A-Z0-9-]+$/ },
    { path: "/admin/users", detail: /\/admin\/users\/[0-9a-f-]{36}$/ },
  ];
  for (const { path, detail } of cardPages) {
    await page.goto(path);
    await waitForContent(page);
    expect(await horizontalOverflow(page), path).toBeLessThanOrEqual(0);
    await expect(page.locator("main table").first(), path).toBeHidden();
    await expect(page.locator(filterNav).first(), path).toBeHidden();
    await expect(page.locator("select#filter-status"), path).toBeVisible();
    const card = page.locator(`main ul a[href^="${path}/"]`).first();
    await expect(card, path).toBeVisible();
    await expect(card.locator("svg").last(), path).toBeVisible();
    await shot(page, `${path.slice(1).replace("/", "-")}-mobile`);
    await card.click();
    await expect(page, path).toHaveURL(detail);
  }

  await page.goto("/admin/users");
  await waitForContent(page);
  const statusBox = await page.locator("select#filter-status").boundingBox();
  const roleBox = await page.locator("select#filter-role").boundingBox();
  expect(statusBox).not.toBeNull();
  expect(roleBox).not.toBeNull();
  if (statusBox && roleBox) {
    expect(Math.abs(statusBox.y - roleBox.y)).toBeLessThan(1);
    expect(Math.abs(statusBox.width - roleBox.width)).toBeLessThan(1);
    expect(roleBox.x).toBeGreaterThan(statusBox.x + statusBox.width);
  }
  await page.locator("select#filter-role").selectOption({ label: "Admin" });
  await expect(page).toHaveURL(/[?&]role=admin/);
  await expect(page.locator("select#filter-role")).toHaveValue("admin");

  await page.goto("/admin/products?status=active");
  await waitForContent(page);
  await expect(page.locator("select#filter-status")).toBeVisible();
  await page.getByRole("button", { name: "Tolak", exact: true }).first().click();
  const reason = page.getByLabel("Alasan (wajib, minimal 5 karakter)");
  await expect(reason).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  const formBox = await page.locator("main form").filter({ has: reason }).boundingBox();
  const rowBox = await page.locator("main tr").filter({ has: reason }).boundingBox();
  expect(formBox).not.toBeNull();
  expect(rowBox).not.toBeNull();
  if (formBox && rowBox) {
    expect(formBox.x + formBox.width).toBeLessThanOrEqual(rowBox.x + rowBox.width);
    expect(formBox.width).toBeGreaterThan(rowBox.width * 0.8);
  }
  await shot(page, "admin-products-reject-mobile");

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/admin/orders");
  await waitForContent(page);
  const orderCell = page.locator("main td[data-label]").first();
  expect(await orderCell.evaluate((element) => getComputedStyle(element).display)).toBe("table-cell");
  await expect(page.locator("main thead").first()).toBeVisible();
  await expect(page.locator('main ul a[href^="/admin/orders/"]').first()).toBeHidden();
  await expect(page.locator("select#filter-status")).toBeVisible();
  await expect(page.locator(filterNav)).toHaveCount(0);
});
