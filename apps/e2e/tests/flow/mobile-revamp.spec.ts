import { type Browser, devices, expect, type Page, test } from "@playwright/test";
import { admin, demo } from "../../support/config";
import { type ApiEnvelope, apiCall, loginViaApi } from "../../support/session";
import { confirmDialog, expectToast, waitForContent } from "../../support/ui";

const pixel = devices["Pixel 7"];

async function hasHorizontalOverflow(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
}

async function setSupportContact(browser: Browser, whatsapp: string, email: string): Promise<void> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  try {
    await loginViaApi(context, admin.email, admin.password);
    const page = await context.newPage();
    await page.goto("/admin/settings");
    await waitForContent(page);
    const form = page.getByRole("form", { name: "Kontak support" });
    await form.getByLabel("Nomor WhatsApp support").fill(whatsapp);
    await form.getByLabel("Email support").fill(email);
    await form.getByRole("button", { name: "Simpan" }).click();
    await confirmDialog(page, "Simpan");
    await expectToast(page, "Kontak support disimpan.");
  } finally {
    await context.close();
  }
}

test.describe("revamp mobile", () => {
  test.use({
    viewport: pixel.viewport,
    userAgent: pixel.userAgent,
    deviceScaleFactor: pixel.deviceScaleFactor,
    isMobile: true,
    hasTouch: true,
  });

  test("tamu yang menekan Akun atau Jual masuk ke layar sambutan", async ({ page }) => {
    await page.goto("/");
    await waitForContent(page);
    const bottomNav = page.getByRole("navigation", { name: "Navigasi bawah" });

    await bottomNav.getByRole("link", { name: "Jual" }).click();
    await expect(page).toHaveURL(/\/welcome\?next=%2Fdashboard%2Fproducts%2Fnew$/);
    await expect(page.getByRole("heading", { name: "Preloved" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Masuk dengan Google" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Daftar dengan email" })).toHaveAttribute(
      "href",
      /\/register\?next=%2Fdashboard%2Fproducts%2Fnew/,
    );
    await expect(page.getByRole("navigation", { name: "Navigasi bawah" })).toBeHidden();
    expect(await hasHorizontalOverflow(page)).toBe(false);

    await page.getByRole("button", { name: "Nanti saja" }).click();
    await expect(page).toHaveURL(/\/$/);

    await page
      .getByRole("navigation", { name: "Navigasi bawah" })
      .getByRole("link", { name: "Akun" })
      .click();
    await expect(page).toHaveURL(/\/welcome$/);
    await page.getByRole("link", { name: "Masuk", exact: true }).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("hub akun, Settings, dan mode libur", async ({ page, context }) => {
    await loginViaApi(context, demo.sellerEmail, demo.password);
    await page.goto("/");
    await waitForContent(page);
    await page
      .getByRole("navigation", { name: "Navigasi bawah" })
      .getByRole("link", { name: "Akun" })
      .click();
    await expect(page).toHaveURL(/\/account$/);

    await expect(page.getByRole("heading", { name: "Akun", level: 1 })).toBeVisible();
    await expect(page.getByText("Lihat profil")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Mulai jual barangmu" })).toBeVisible();
    await expect(page.getByRole("link", { name: /Saldo/ })).toContainText("Rp");
    for (const label of ["Wishlist", "Pesanan", "Mengikuti", "Listing saya", "Ulasan"]) {
      await expect(page.getByRole("link", { name: label, exact: true })).toBeVisible();
    }
    await expect(page.getByRole("button", { name: /Bagikan toko/ })).toBeVisible();
    expect(await hasHorizontalOverflow(page)).toBe(false);

    const vacation = page.getByRole("switch", { name: /Mode libur/ });
    if ((await vacation.getAttribute("aria-checked")) === "true") {
      await vacation.click();
      await page.getByRole("dialog").getByRole("button", { name: "Matikan" }).click();
      await expect(vacation).toHaveAttribute("aria-checked", "false");
    }
    await vacation.click();
    const onDialog = page.getByRole("dialog");
    await expect(onDialog.getByText("Aktifkan mode libur?")).toBeVisible();
    await expect(onDialog).toContainText("sampai");
    await onDialog.getByRole("button", { name: "Aktifkan" }).click();
    await expectToast(page, /mode libur/i);
    await expect(vacation).toHaveAttribute("aria-checked", "true");
    await expect(vacation).toContainText("Sampai");
    const me = await apiCall<ApiEnvelope<{ user: { vacation_ends_at: string | null } }>>(
      context.request,
      "GET",
      "/auth/me",
    );
    const endsAt = me.data.user.vacation_ends_at;
    expect(endsAt).not.toBeNull();
    const days = (new Date(endsAt ?? 0).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(29.9);
    expect(days).toBeLessThanOrEqual(30);

    await vacation.click();
    await expect(page.getByRole("dialog").getByText("Matikan mode libur?")).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Matikan" }).click();
    await expect(vacation).toHaveAttribute("aria-checked", "false");

    await page.getByRole("link", { name: "Settings", exact: true }).click();
    await expect(page).toHaveURL(/\/account\/settings$/);
    for (const label of [
      "Edit profil",
      "Keamanan akun",
      "Preferensi notifikasi",
      "Alamat",
      "Rekening bank",
      "Pengguna diblokir",
      "Hapus akun",
    ]) {
      await expect(page.getByRole("link", { name: label, exact: true })).toBeVisible();
    }
    await page.getByRole("button", { name: "Keluar", exact: true }).click();
    const logout = page.getByRole("dialog");
    await expect(logout.getByText("Keluar dari akun?")).toBeVisible();
    await logout.getByRole("button", { name: "Batal" }).click();
    await expect(logout).toBeHidden();
    await expect(page).toHaveURL(/\/account\/settings$/);
    expect(await hasHorizontalOverflow(page)).toBe(false);
  });

  test("pesanan: tab Dibeli/Terjual dan pill grup status", async ({ page, context }) => {
    await loginViaApi(context, demo.sellerEmail, demo.password);
    await page.goto("/dashboard/orders");
    await waitForContent(page);

    const sides = page.getByRole("navigation", { name: "Jenis pesanan" });
    await expect(sides.getByRole("link", { name: "Terjual" })).toHaveAttribute("aria-current", "page");
    const pills = page.getByRole("navigation", { name: "Filter status pesanan" });
    for (const label of ["Semua", "Dalam proses", "Selesai", "Dibatalkan"]) {
      await expect(pills.getByRole("link", { name: label })).toBeVisible();
    }
    await expect(pills.getByRole("link", { name: "Semua" })).toHaveAttribute("aria-current", "page");

    await pills.getByRole("link", { name: "Selesai" }).click();
    await expect(page).toHaveURL(/\/dashboard\/orders\?group=completed$/);
    await waitForContent(page);
    await expect(pills.getByRole("link", { name: "Selesai" })).toHaveAttribute("aria-current", "page");
    expect(await hasHorizontalOverflow(page)).toBe(false);

    await sides.getByRole("link", { name: "Dibeli" }).click();
    await expect(page).toHaveURL(/\/account\/orders$/);
    await expect(
      page.getByRole("navigation", { name: "Jenis pesanan" }).getByRole("link", { name: "Dibeli" }),
    ).toHaveAttribute("aria-current", "page");
  });

  test("saldo: total keuntungan dan penjelasan dana tertahan", async ({ page, context }) => {
    await loginViaApi(context, demo.sellerEmail, demo.password);
    await page.goto("/account/wallet");
    await waitForContent(page);

    await expect(page.locator("[data-wallet-available]")).toContainText("Rp");
    await expect(page.getByText("Total keuntungan")).toBeVisible();
    await expect(page.locator("[data-wallet-earnings]")).toContainText("Rp");
    await expect(page.getByText(/\d+ pesanan selesai/)).toBeVisible();
    await expect(page.getByRole("link", { name: /Riwayat penarikan/ })).toBeVisible();

    const ledger = page.getByRole("region", { name: "Riwayat saldo" });
    const entry = ledger.getByRole("listitem").filter({ hasText: /ORD-/ }).first();
    await expect(entry).toContainText(/Saldo Rp/);
    await expect(entry).not.toContainText(/pesanan ORD-/i);
    const entryBox = await entry.boundingBox();
    expect(entryBox?.height ?? 0).toBeLessThan(90);

    await page.getByRole("button", { name: "Apa itu dana tertahan?" }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toContainText("dana tertahan");
    await sheet.getByRole("button", { name: "Tutup" }).first().click();
    await expect(sheet).toBeHidden();
    expect(await hasHorizontalOverflow(page)).toBe(false);
  });

  test("detail pesanan: Bantuan dengan Hubungi support dari pengaturan admin", async ({
    page,
    context,
    browser,
  }) => {
    await setSupportContact(browser, "081234567890", "bantuan@e2e.preloved.test");
    try {
      await loginViaApi(context, demo.sellerEmail, demo.password);
      const orders = await apiCall<ApiEnvelope<Array<{ order_number: string }>>>(
        context.request,
        "GET",
        "/orders?role=selling",
      );
      const order = orders.data[0];
      expect(order).toBeDefined();
      await page.goto(`/dashboard/orders/${order?.order_number}`);
      await waitForContent(page);

      await expect(page.getByRole("heading", { name: "Bantuan" })).toBeVisible();
      await page.getByRole("button", { name: /Hubungi support/ }).click();
      const sheet = page.getByRole("dialog");
      await expect(sheet.getByRole("link", { name: "Chat WhatsApp" })).toHaveAttribute(
        "href",
        new RegExp(`^https://wa\\.me/6281234567890\\?text=.*${order?.order_number}`),
      );
      await expect(sheet.getByRole("link", { name: "Kirim email" })).toHaveAttribute(
        "href",
        /^mailto:bantuan@e2e\.preloved\.test\?subject=/,
      );
    } finally {
      await setSupportContact(browser, "", "");
    }
  });
});

test.describe("revamp mobile di desktop", () => {
  test("/account pindah ke profil dan /welcome pindah ke login", async ({ page, context }) => {
    await page.goto("/welcome?next=%2Faccount%2Fwishlist");
    await expect(page).toHaveURL(/\/login\?next=%2Faccount%2Fwishlist$/);

    await loginViaApi(context, demo.sellerEmail, demo.password);
    await page.goto("/account");
    await expect(page).toHaveURL(/\/account\/profile$/);
  });
});
