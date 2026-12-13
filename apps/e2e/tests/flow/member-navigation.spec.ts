import { devices, expect, type Page, test } from "@playwright/test";
import { demo } from "../../support/config";
import { type ApiEnvelope, apiCall, loginViaApi } from "../../support/session";
import { waitForContent } from "../../support/ui";

const pixel = devices["Pixel 7"];

async function hasHorizontalOverflow(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
}

test.describe("menu akun member di mobile", () => {
  test.use({
    viewport: pixel.viewport,
    userAgent: pixel.userAgent,
    deviceScaleFactor: pixel.deviceScaleFactor,
    isMobile: true,
    hasTouch: true,
  });

  test("panah kembali menuju menu induk, tanpa drawer navigasi akun", async ({ page, context }) => {
    await loginViaApi(context, demo.sellerEmail, demo.password);
    const cases = [
      { path: "/account/profile", back: "/account/settings" },
      { path: "/account/addresses", back: "/account/settings" },
      { path: "/account/wishlist", back: "/account" },
      { path: "/dashboard/orders", back: "/account" },
      { path: "/account/wallet/withdrawals", back: "/account/wallet" },
      { path: "/dashboard/products/new", back: "/dashboard/products" },
    ];
    for (const { path, back } of cases) {
      await page.goto(path);
      await waitForContent(page);
      await expect(page.getByRole("button", { name: /Buka navigasi akun/ }), path).toHaveCount(0);
      await expect(page.locator("aside"), path).toBeHidden();
      const arrow = page.locator("main").getByRole("link", { name: "Kembali" }).first();
      await expect(arrow, path).toBeVisible();
      await expect(arrow, path).toHaveAttribute("href", back);
      expect(await hasHorizontalOverflow(page), path).toBe(false);
    }

    await page.goto("/account/profile");
    await waitForContent(page);
    await page.locator("main").getByRole("link", { name: "Kembali" }).first().click();
    await expect(page).toHaveURL(/\/account\/settings$/);
  });

  test("header chat: Laporkan dan Blokir ada di menu titik tiga di mobile", async ({ page, context }) => {
    await loginViaApi(context, demo.buyerEmail, demo.password);
    const conversations = await apiCall<ApiEnvelope<Array<{ id: string }>>>(
      context.request,
      "GET",
      "/conversations",
    );
    const conversation = conversations.data[0];
    expect(conversation).toBeDefined();
    await page.goto(`/inbox/${conversation?.id}`);
    await waitForContent(page);

    const header = page.locator("main header").first();
    const more = header.getByRole("button", { name: "Aksi lainnya" });
    await expect(more).toBeVisible();
    await expect(header.getByRole("button", { name: "Blokir" })).toBeHidden();
    await expect(header.getByRole("button", { name: "Laporkan pengguna" })).toBeHidden();
    expect(await hasHorizontalOverflow(page)).toBe(false);

    await more.click();
    await expect(more).toHaveAttribute("aria-expanded", "true");
    await expect(header.getByRole("button", { name: "Blokir" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(more).toHaveAttribute("aria-expanded", "false");
    await expect(more).toBeFocused();

    await more.click();
    await header.getByRole("button", { name: "Laporkan pengguna" }).click();
    const reportDialog = page.getByRole("dialog", { name: "Laporkan pengguna" });
    await expect(reportDialog).toBeVisible();
    await expect(more).toHaveAttribute("aria-expanded", "false");
    await reportDialog.getByRole("button", { name: "Batal" }).click();
    await expect(reportDialog).toBeHidden();

    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(more).toBeHidden();
    await expect(header.getByRole("button", { name: "Blokir" })).toBeVisible();
    await expect(header.getByRole("button", { name: "Laporkan pengguna" })).toBeVisible();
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
