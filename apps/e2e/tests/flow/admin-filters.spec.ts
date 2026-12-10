import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { type Browser, type BrowserContext, expect, type Page, test } from "@playwright/test";
import { admin } from "../../support/config";
import { loginViaApi } from "../../support/session";

const shotDir = join(import.meta.dirname, "../../screenshots/admin-filters");

async function shot(page: Page, name: string): Promise<void> {
  mkdirSync(shotDir, { recursive: true });
  await page.screenshot({ path: join(shotDir, `${name}.png`), fullPage: false });
}

async function adminContext(browser: Browser, width: number): Promise<BrowserContext> {
  const context = await browser.newContext({ viewport: { width, height: width < 640 ? 812 : 900 } });
  await loginViaApi(context, admin.email, admin.password);
  return context;
}

async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

test("brand: filter Semua menampilkan semua status dan form gabung rapi di mobile", async ({ browser }) => {
  const context = await adminContext(browser, 375);
  const page = await context.newPage();
  await page.goto("/admin/brands");
  const filters = page.getByRole("navigation", { name: "Filter" });
  await expect(filters.getByRole("link", { name: "Menunggu" })).toHaveAttribute("aria-current", "page");

  await filters.getByRole("link", { name: "Semua" }).click();
  await expect(page).toHaveURL(/\/admin\/brands\?status=all$/);
  await expect(filters.getByRole("link", { name: "Semua" })).toHaveAttribute("aria-current", "page");
  await expect(filters.getByRole("link", { name: "Menunggu" })).not.toHaveAttribute("aria-current", "page");
  await expect(page.locator("tbody").getByText("Aktif", { exact: true }).first()).toBeVisible();

  await filters.getByRole("link", { name: "Aktif" }).click();
  await expect(page).toHaveURL(/status=active/);
  const row = page.locator("tbody tr").first();
  await row.getByRole("button", { name: "Gabungkan" }).click();
  const form = row.locator("form");
  await expect(form.getByLabel("Brand tujuan")).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  const rowBox = await row.boundingBox();
  const formBox = await form.boundingBox();
  expect(rowBox && formBox).toBeTruthy();
  if (rowBox && formBox) expect(formBox.x + formBox.width).toBeLessThanOrEqual(rowBox.x + rowBox.width);
  await form.scrollIntoViewIfNeeded();
  await shot(page, "01-brand-gabung-mobile");
  await context.close();
});

test("laporan: filter Status dan Target jadi dropdown di mobile", async ({ browser }) => {
  const context = await adminContext(browser, 375);
  const page = await context.newPage();
  await page.goto("/admin/reports");
  await expect(page.getByRole("navigation", { name: "Status" })).toBeHidden();
  await expect(page.getByRole("navigation", { name: "Target" })).toBeHidden();
  const status = page.getByRole("combobox", { name: "Status", exact: true });
  const target = page.getByRole("combobox", { name: "Target", exact: true });
  await expect(status).toBeVisible();
  await expect(target).toBeVisible();
  await expect(status.locator("option:checked")).toHaveText("Terbuka");
  const statusBox = await status.boundingBox();
  const targetBox = await target.boundingBox();
  if (statusBox && targetBox) expect(Math.abs(statusBox.y - targetBox.y)).toBeLessThan(2);
  await status.selectOption({ label: "Semua" });
  await expect(page).toHaveURL(/status=all/);
  await expect(
    page.getByRole("combobox", { name: "Status", exact: true }).locator("option:checked"),
  ).toHaveText("Semua");
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  await shot(page, "02-laporan-mobile");
  await context.close();

  const desktop = await adminContext(browser, 1280);
  const wide = await desktop.newPage();
  await wide.goto("/admin/reports");
  await expect(wide.getByRole("navigation", { name: "Status" })).toBeVisible();
  await expect(wide.getByRole("combobox", { name: "Status", exact: true })).toBeHidden();
  await desktop.close();
});

test("audit log: filter disembunyikan di mobile dan dibuka lewat tombol", async ({ browser }) => {
  const context = await adminContext(browser, 375);
  const page = await context.newPage();
  await page.goto("/admin/audit-logs");
  const toggle = page.getByRole("button", { name: /^Filter/ });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByLabel("Aksi")).toBeHidden();
  await shot(page, "03-audit-tertutup-mobile");

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByLabel("Aksi")).toBeVisible();
  await page.getByLabel("Aksi").fill("brand");
  await page.getByRole("button", { name: "Terapkan" }).click();
  await expect(page).toHaveURL(/action=brand/);
  await expect(page.getByRole("button", { name: "Filter (1)" })).toBeVisible();
  expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
  await page.getByRole("button", { name: "Filter (1)" }).click();
  await shot(page, "04-audit-terbuka-mobile");
  await context.close();

  const desktop = await adminContext(browser, 1280);
  const wide = await desktop.newPage();
  await wide.goto("/admin/audit-logs");
  await expect(wide.getByRole("button", { name: /^Filter/ })).toBeHidden();
  await expect(wide.getByLabel("Aksi")).toBeVisible();
  await desktop.close();
});
