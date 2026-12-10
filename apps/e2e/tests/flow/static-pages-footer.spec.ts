import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { waitForContent } from "../../support/ui";

const shotDir = join(import.meta.dirname, "../../screenshots/static-footer");
const staticPaths = ["/terms", "/privacy", "/prohibited-items"];

async function shot(page: Page, name: string, fullPage = false): Promise<void> {
  mkdirSync(shotDir, { recursive: true });
  await page.screenshot({ path: join(shotDir, `${name}.png`), fullPage });
}

test("halaman statis desktop: selebar kontainer dengan border tipis membulat", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  for (const path of staticPaths) {
    await page.goto(path);
    await waitForContent(page);
    const article = page.locator("[data-legal-article]");
    await expect(article.getByRole("heading", { level: 1 })).toBeVisible();
    const style = await article.evaluate((element) => {
      const computed = getComputedStyle(element);
      return {
        width: element.getBoundingClientRect().width,
        border: computed.borderTopWidth,
        radius: Number.parseFloat(computed.borderTopLeftRadius),
      };
    });
    expect(style.width, path).toBe(1120);
    expect(style.border, path).toBe("1px");
    expect(style.radius, path).toBeGreaterThan(0);
  }
  await page.goto("/terms");
  await waitForContent(page);
  await shot(page, "terms-desktop");
});

test("footer mobile: semua item rata tengah dengan font 10% lebih kecil", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/terms");
  await waitForContent(page);
  const article = page.locator("[data-legal-article]");
  expect(await article.evaluate((element) => getComputedStyle(element).borderTopWidth)).toBe("0px");

  const footer = page.locator("footer").last();
  await footer.scrollIntoViewIfNeeded();
  const layout = await footer.evaluate((element) => {
    const items = Array.from(element.querySelectorAll("p, nav a"));
    return {
      center: document.documentElement.clientWidth / 2,
      fontSizes: items.map((item) => getComputedStyle(item).fontSize),
      lineCenters: (() => {
        const rows = new Map<number, { left: number; right: number }>();
        for (const item of items) {
          const box = item.getBoundingClientRect();
          const key = Math.round(box.top);
          const row = rows.get(key);
          rows.set(key, {
            left: Math.min(row?.left ?? box.left, box.left),
            right: Math.max(row?.right ?? box.right, box.right),
          });
        }
        return Array.from(rows.values()).map((row) => (row.left + row.right) / 2);
      })(),
    };
  });
  expect(layout.fontSizes).toHaveLength(4);
  for (const size of layout.fontSizes) expect(size).toBe("12.6px");
  expect(layout.lineCenters.length).toBeGreaterThanOrEqual(2);
  for (const center of layout.lineCenters) expect(Math.abs(center - layout.center)).toBeLessThanOrEqual(1);
  expect(await footer.evaluate((element) => element.scrollWidth - element.clientWidth)).toBeLessThanOrEqual(
    0,
  );
  await shot(page, "terms-mobile", true);

  await page.setViewportSize({ width: 1280, height: 900 });
  const desktopSize = await footer.locator("p").evaluate((element) => getComputedStyle(element).fontSize);
  expect(desktopSize).toBe("14px");
});
