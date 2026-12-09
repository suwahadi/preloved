import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { apiCall } from "../../support/session";

const shotDir = join(import.meta.dirname, "../../screenshots/gallery");

async function shot(page: Page, name: string): Promise<void> {
  mkdirSync(shotDir, { recursive: true });
  await page.screenshot({ path: join(shotDir, `${name}.png`) });
}

type ProductSummary = { slug: string };
type ProductImages = { images: unknown[] };

async function productWithPhotos(page: Page): Promise<{ slug: string; count: number }> {
  const list = await apiCall<{ data: ProductSummary[] }>(page.request, "GET", "/search?limit=30");
  for (const item of list.data) {
    const detail = await apiCall<{ data: ProductImages }>(page.request, "GET", `/products/${item.slug}`);
    if (detail.data.images.length > 1) return { slug: item.slug, count: detail.data.images.length };
  }
  throw new Error("Tidak ada produk dengan lebih dari satu foto");
}

async function trackPosition(page: Page): Promise<{ left: number; width: number }> {
  return page
    .getByRole("region", { name: "Galeri foto" })
    .locator("ul")
    .first()
    .evaluate((element) => ({ left: element.scrollLeft, width: element.clientWidth }));
}

async function expectSlide(page: Page, index: number): Promise<void> {
  await expect
    .poll(async () => {
      const { left, width } = await trackPosition(page);
      return Math.round(left / width);
    })
    .toBe(index);
  await expect
    .poll(async () => {
      const { left, width } = await trackPosition(page);
      return Math.abs(left - index * width);
    })
    .toBeLessThan(2);
}

for (const viewport of [
  { name: "desktop", width: 1920, height: 1080 },
  { name: "mobile", width: 390, height: 844 },
]) {
  test(`thumbnail menggeser slide dan foto besar membuka lightbox (${viewport.name})`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const product = await productWithPhotos(page);
    await page.goto(`/products/${product.slug}`);
    const gallery = page.getByRole("region", { name: "Galeri foto" });
    const second = gallery.getByRole("button", { name: `Foto 2 dari ${product.count}`, exact: true });
    const first = gallery.getByRole("button", { name: `Foto 1 dari ${product.count}`, exact: true });

    await second.click();
    await expectSlide(page, 1);
    await expect(second).toHaveAttribute("aria-current", "true");
    await first.click();
    await expectSlide(page, 0);
    await expect(first).toHaveAttribute("aria-current", "true");
    await second.click();
    await expectSlide(page, 1);
    await shot(page, `${viewport.name}-01-thumbnail`);

    const popupPromise = page.waitForEvent("popup", { timeout: 1000 }).catch(() => null);
    const opener = gallery.getByRole("button", {
      name: `Buka foto ukuran penuh: Foto 2 dari ${product.count}`,
    });
    await opener.click();
    expect(await popupPromise).toBeNull();
    const lightbox = page.getByRole("dialog", { name: "Foto ukuran penuh" });
    await expect(lightbox).toBeVisible();
    await expect(lightbox.getByText(`Foto 2 dari ${product.count}`)).toBeAttached();
    await expect(lightbox.getByRole("button", { name: "Tutup foto" })).toBeFocused();
    await expect(lightbox.getByRole("button", { name: "Foto berikutnya" })).toBeDisabled();
    await shot(page, `${viewport.name}-02-lightbox`);

    await lightbox.getByRole("button", { name: "Foto sebelumnya" }).click();
    await expect(lightbox.getByText(`Foto 1 dari ${product.count}`)).toBeAttached();
    await expect(lightbox.getByRole("button", { name: "Foto sebelumnya" })).toBeDisabled();
    await expect(lightbox.getByRole("button", { name: "Foto berikutnya" })).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(lightbox.getByText(`Foto 2 dari ${product.count}`)).toBeAttached();
    await page.keyboard.press("ArrowLeft");
    await expect(lightbox.getByText(`Foto 1 dari ${product.count}`)).toBeAttached();

    await page.keyboard.press("Escape");
    await expect(lightbox).toHaveCount(0);
    await expectSlide(page, 0);
    await expect(first).toHaveAttribute("aria-current", "true");
    await expect(
      gallery.getByRole("button", { name: `Buka foto ukuran penuh: Foto 1 dari ${product.count}` }),
    ).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe("");
  });
}
