import { devices, expect, type Page, test } from "@playwright/test";
import { admin } from "../../support/config";
import { loginViaApi } from "../../support/session";
import { waitForContent } from "../../support/ui";

const pixel = devices["Pixel 7"];

async function rootOverflow(page: Page): Promise<string> {
  return page.evaluate(() => document.documentElement.style.overflow);
}

async function hasHorizontalOverflow(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
}

test.describe("menu admin di mobile", () => {
  test.use({
    viewport: pixel.viewport,
    userAgent: pixel.userAgent,
    deviceScaleFactor: pixel.deviceScaleFactor,
    isMobile: true,
    hasTouch: true,
  });

  test("drawer buka, tutup, kunci scroll, fokus, dan navigasi", async ({ page, context }) => {
    await loginViaApi(context, admin.email, admin.password);
    await page.goto("/admin/settings");
    await waitForContent(page);

    const trigger = page.getByRole("button", { name: /Buka menu admin/ });
    const dialog = page.getByRole("dialog", { name: "Menu admin" });
    const closeButton = dialog.getByRole("button", { name: "Tutup menu admin" });

    await expect(trigger).toBeVisible();
    await expect(trigger).toContainText("Pengaturan");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(page.locator("aside")).toBeHidden();
    await expect(dialog).toBeHidden();
    expect(await hasHorizontalOverflow(page)).toBe(false);

    await trigger.click();
    await expect(dialog).toBeVisible();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(closeButton).toBeFocused();
    expect(await rootOverflow(page)).toBe("hidden");
    const activeLink = dialog.getByRole("link", { name: "Pengaturan" });
    await expect(activeLink).toHaveAttribute("aria-current", "page");
    await expect(activeLink).toBeInViewport();

    await page.keyboard.press("Shift+Tab");
    await expect(activeLink).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(closeButton).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(await rootOverflow(page)).toBe("");

    await trigger.click();
    await expect(dialog).toBeVisible();
    const viewport = page.viewportSize();
    if (!viewport) throw new Error("Viewport tidak tersedia");
    await page.mouse.click(viewport.width - 16, viewport.height / 2);
    await expect(dialog).toBeHidden();
    expect(await rootOverflow(page)).toBe("");

    await trigger.click();
    await closeButton.click();
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();

    await trigger.click();
    await dialog.getByRole("link", { name: "Pesanan" }).click();
    await expect(page).toHaveURL(/\/admin\/orders$/);
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: /Buka menu admin/ })).toContainText("Pesanan");
    expect(await rootOverflow(page)).toBe("");
    expect(await hasHorizontalOverflow(page)).toBe(false);
  });
});

test.describe("sidebar admin di desktop", () => {
  test.use({ viewport: { width: 1280, height: 560 } });

  test("sidebar menempel di bawah header dan scroll sendiri", async ({ page, context }) => {
    await loginViaApi(context, admin.email, admin.password);
    await page.goto("/admin/settings");
    await waitForContent(page);

    const aside = page.locator("aside");
    await expect(aside).toBeVisible();
    await expect(page.getByRole("button", { name: /Buka menu admin/ })).toBeHidden();
    await expect(aside.getByRole("link", { name: "Pengaturan" })).toBeInViewport();

    const metrics = await aside.evaluate((element) => ({
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
    }));
    expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);

    await page.mouse.move(800, 400);
    await page.mouse.wheel(0, 1200);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    const box = await aside.boundingBox();
    expect(box?.y).toBe(56);
    expect(await hasHorizontalOverflow(page)).toBe(false);
  });
});
