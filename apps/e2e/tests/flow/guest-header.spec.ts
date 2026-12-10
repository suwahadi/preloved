import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { demo } from "../../support/config";
import { loginViaApi } from "../../support/session";
import { waitForContent } from "../../support/ui";

const shotDir = join(import.meta.dirname, "../../screenshots/guest-header");

async function measureHeader(page: Page) {
  return page
    .locator("header")
    .first()
    .evaluate((header) => {
      const viewport = document.documentElement.clientWidth;
      const logo = header.querySelector<HTMLElement>('a[href="/"]');
      const items = Array.from(header.querySelectorAll<HTMLElement>("nav > a, nav > button")).filter((item) =>
        item.checkVisibility(),
      );
      return {
        overflow: document.documentElement.scrollWidth - viewport,
        logoTruncated: logo ? logo.scrollWidth > logo.clientWidth : true,
        logoSize: logo ? getComputedStyle(logo).fontSize : "",
        rightEdge: Math.max(...items.map((item) => item.getBoundingClientRect().right)),
        smallestTarget: Math.min(...items.map((item) => item.getBoundingClientRect().height)),
        viewport,
      };
    });
}

test("header tamu mobile: tanpa overflow, logo utuh, tombol Masuk dan Daftar terlihat penuh", async ({
  page,
}) => {
  mkdirSync(shotDir, { recursive: true });
  for (const width of [320, 360, 375, 390, 414]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/search");
    await waitForContent(page);
    await expect(page.getByRole("link", { name: "Daftar", exact: true })).toBeVisible();
    await expect(page.locator('header a[href="/"]').first()).toHaveText("Preloved");
    const header = await measureHeader(page);
    expect(header.overflow, `${width}px`).toBeLessThanOrEqual(0);
    expect(header.logoTruncated, `${width}px`).toBe(false);
    expect(header.logoSize, `${width}px`).toBe("16px");
    expect(header.rightEdge, `${width}px`).toBeLessThanOrEqual(header.viewport - 16);
    expect(header.smallestTarget, `${width}px`).toBeGreaterThanOrEqual(36);
    await page.screenshot({
      path: join(shotDir, `guest-${width}.png`),
      clip: { x: 0, y: 0, width, height: 64 },
    });
  }

  await page.setViewportSize({ width: 1280, height: 800 });
  const desktop = await measureHeader(page);
  expect(desktop.logoSize).toBe("16px");
  const padding = await page
    .getByRole("link", { name: "Daftar", exact: true })
    .evaluate((element) => getComputedStyle(element).paddingLeft);
  expect(padding).toBe("16px");
});

test("header member mobile tetap tanpa overflow", async ({ page, context }) => {
  await loginViaApi(context, demo.buyerEmail, demo.password);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/search");
  await waitForContent(page);
  const header = await measureHeader(page);
  expect(header.overflow).toBeLessThanOrEqual(0);
  expect(header.logoTruncated).toBe(false);
  expect(header.rightEdge).toBeLessThanOrEqual(header.viewport - 16);
});
