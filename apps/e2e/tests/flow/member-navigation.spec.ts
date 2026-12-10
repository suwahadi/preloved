import { devices, expect, type Page, test } from "@playwright/test";
import { demo } from "../../support/config";
import { loginViaApi } from "../../support/session";
import { waitForContent } from "../../support/ui";

const pixel = devices["Pixel 7"];

async function hasHorizontalOverflow(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
}

test.describe("menu akun member di mobile", () => {
  test.use({
    viewport: pixel.viewport,
    userAgent: pixel.userAgent,
    deviceScaleFactor: pixel.deviceScaleFactor,
    isMobile: true,
    hasTouch: true,
  });

  test("drawer menampilkan grup, menandai halaman aktif, dan pindah ke halaman penjual", async ({
    page,
    context,
  }) => {
    await loginViaApi(context, demo.sellerEmail, demo.password);
    await page.goto("/account/profile");
    await waitForContent(page);

    const trigger = page.getByRole("button", { name: /Buka navigasi akun/ });
    const dialog = page.getByRole("dialog", { name: "Akun saya" });

    await expect(trigger).toBeVisible();
    await expect(trigger).toContainText("Profil");
    await expect(page.locator("aside")).toBeHidden();
    expect(await hasHorizontalOverflow(page)).toBe(false);

    await trigger.click();
    await expect(dialog).toBeVisible();
    for (const group of ["Belanja", "Jualan", "Keuangan", "Pengaturan akun"]) {
      await expect(dialog.getByText(group, { exact: true })).toBeVisible();
    }
    await expect(dialog.getByRole("link", { name: "Profil" })).toHaveAttribute("aria-current", "page");

    await dialog.getByRole("link", { name: "Pesanan masuk" }).click();
    await expect(page).toHaveURL(/\/dashboard\/orders$/);
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: /Buka navigasi akun/ })).toContainText("Pesanan masuk");
    expect(await hasHorizontalOverflow(page)).toBe(false);
  });
});

test.describe("sidebar akun member di desktop", () => {
  test.use({ viewport: { width: 1280, height: 720 } });

  test("satu sidebar untuk halaman akun dan penjual", async ({ page, context }) => {
    await loginViaApi(context, demo.sellerEmail, demo.password);
    await page.goto("/dashboard/products/new");
    await waitForContent(page);

    const aside = page.locator("aside");
    await expect(aside).toBeVisible();
    await expect(page.getByRole("button", { name: /Buka navigasi akun/ })).toBeHidden();
    await expect(aside.getByRole("link", { name: "Listing saya" })).toHaveAttribute("aria-current", "page");

    await aside.getByRole("link", { name: "Saldo" }).click();
    await expect(page).toHaveURL(/\/account\/wallet$/);
    await expect(page.locator("aside").getByRole("link", { name: "Saldo" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(await hasHorizontalOverflow(page)).toBe(false);
  });
});
