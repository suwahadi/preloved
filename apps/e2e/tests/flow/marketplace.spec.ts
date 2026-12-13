import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { type BrowserContext, expect, type Page, test } from "@playwright/test";
import { admin } from "../../support/config";
import { pngFixture, uniquePhone, uniqueSuffix } from "../../support/fixtures";
import { settlePayment, waitForLink } from "../../support/mail";
import { loginViaApi } from "../../support/session";
import { confirmDialog, expectToast } from "../../support/ui";

const shotDir = join(import.meta.dirname, "../../screenshots/flow");
let shotIndex = 0;

async function shot(page: Page, name: string): Promise<void> {
  shotIndex += 1;
  await page.screenshot({
    path: join(shotDir, `${String(shotIndex).padStart(2, "0")}-${name}.png`),
    fullPage: true,
  });
}

type Person = { name: string; email: string; password: string; username: string; phone: string };

function person(role: string, suffix: string): Person {
  return {
    name: `${role === "seller" ? "Sari" : "Bima"} E2E ${suffix}`,
    email: `${role}-${suffix}@e2e.preloved.test`,
    password: `Preloved-${role}-${suffix}!`,
    username: `${role}_${suffix}`.slice(0, 30),
    phone: uniquePhone(),
  };
}

async function newPage(context: BrowserContext): Promise<Page> {
  return context.newPage();
}

async function registerAndVerify(page: Page, user: Person, screenshotName?: string): Promise<void> {
  await page.goto("/register");
  await page.getByLabel("Nama lengkap").fill(user.name);
  await page.getByLabel("Email").fill(user.email);
  await page.getByLabel("Password", { exact: true }).fill(user.password);
  await page.getByLabel(/Saya menyetujui/).check();
  await page.getByLabel("Saya berusia 17 tahun ke atas.").check();
  if (screenshotName) await shot(page, screenshotName);
  await page.getByRole("button", { name: "Daftar", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("Email kamu belum terverifikasi.")).toBeVisible();
  const link = await waitForLink(user.email, "/verify-email");
  await page.goto(link);
  await expect(page.getByText("Email kamu sudah terverifikasi.")).toBeVisible();
  if (screenshotName) await shot(page, "email-terverifikasi");
}

async function completeProfile(page: Page, user: Person): Promise<void> {
  await page.goto("/account/profile");
  await page.getByLabel("Username").fill(user.username);
  await page.getByLabel("Nomor HP").fill(user.phone);
  await page.getByRole("button", { name: "Simpan" }).click();
  await expectToast(page, "Profil disimpan.");
}

async function addAddress(page: Page, user: Person): Promise<void> {
  await page.goto("/account/addresses");
  const addButton = page.getByRole("button", { name: "Tambah alamat" });
  if (await addButton.isVisible()) await addButton.click();
  await page.getByLabel("Label (contoh: Rumah, Kantor)").fill("Rumah");
  await page.getByLabel("Nama penerima").fill(user.name);
  await page.getByLabel("Nomor HP penerima").fill(user.phone);
  const province = page.locator("#address-province");
  await province.selectOption({ index: 1 });
  const city = page.locator("#address-city");
  await expect(city.locator("option")).not.toHaveCount(1);
  await city.selectOption({ index: 1 });
  await page.getByLabel("Kecamatan").fill("Kebayoran Baru");
  await page.getByLabel("Kode pos").fill("12120");
  await page
    .getByLabel("Alamat lengkap (jalan, nomor, RT/RW, patokan)")
    .fill("Jl. Melati No. 12, RT 01/RW 02");
  await page.getByRole("button", { name: "Simpan" }).click();
  await expectToast(page, "Alamat disimpan.");
}

test.describe.configure({ mode: "serial" });

test("alur lengkap: daftar, jual, nego, bayar, kirim, ulasan, tarik saldo, admin proses", async ({
  browser,
}) => {
  mkdirSync(shotDir, { recursive: true });
  const suffix = uniqueSuffix();
  const seller = person("seller", suffix);
  const buyer = person("buyer", suffix);
  const title = `Jaket Denim Levis Uji ${suffix}`;
  const sellerContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const buyerContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const adminContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const sellerPage = await newPage(sellerContext);
  const buyerPage = await newPage(buyerContext);
  let productSlug = "";
  let orderNumber = "";

  await test.step("penjual daftar, verifikasi email, dan lengkapi profil", async () => {
    await registerAndVerify(sellerPage, seller, "daftar");
    await completeProfile(sellerPage, seller);
    await addAddress(sellerPage, seller);
  });

  await test.step("penjual membuat dan menerbitkan listing", async () => {
    await sellerPage.goto("/dashboard/products/new");
    await sellerPage.getByLabel("Judul").fill(title);
    await sellerPage
      .getByLabel("Deskripsi")
      .fill("Jaket denim original, dipakai dua kali. Tidak ada noda atau sobek. Ukuran pas badan.");
    const category = sellerPage.locator("#listing-category");
    const categoryValue = await category.locator("optgroup option").first().getAttribute("value");
    await category.selectOption(categoryValue ?? "");
    const size = sellerPage.locator("#listing-size");
    await expect(size).toBeEnabled();
    await size.selectOption({ index: 1 });
    await sellerPage.getByRole("combobox", { name: "Brand" }).fill("Levi");
    await sellerPage.getByRole("button", { name: "Levi's", exact: true }).click();
    await sellerPage.locator("#listing-gender").selectOption({ label: "Unisex" });
    await sellerPage.locator("#listing-condition").selectOption({ label: "Sangat baik" });
    await sellerPage.locator("#listing-color").selectOption({ index: 1 });
    await sellerPage.locator("fieldset").filter({ hasText: "Style" }).getByRole("checkbox").first().check();
    await sellerPage.getByLabel("Harga (Rp)").fill("250000");
    await sellerPage.getByLabel("Ongkir yang ditanggung pembeli (Rp)").fill("15000");
    await sellerPage
      .locator("input[type=file]")
      .first()
      .setInputFiles([
        { name: "depan.png", mimeType: "image/png", buffer: await pngFixture(browser, "Depan", 210) },
      ]);
    await expect(sellerPage.getByRole("img", { name: "depan.png" })).toBeVisible();
    await expect(sellerPage.getByText("1/10 foto dipilih")).toBeVisible();
    await shot(sellerPage, "form-listing");
    await sellerPage.getByRole("button", { name: "Simpan draf" }).click();
    await expect(sellerPage).toHaveURL(/\/dashboard\/products\/[^/]+\/edit/, { timeout: 30_000 });
    await expect(sellerPage.locator('img[alt^="Foto"]')).toHaveCount(1, { timeout: 30_000 });
    await sellerPage
      .locator("input[type=file]")
      .first()
      .setInputFiles([
        { name: "belakang.png", mimeType: "image/png", buffer: await pngFixture(browser, "Belakang", 30) },
      ]);
    await expect(sellerPage.locator('img[alt^="Foto"]')).toHaveCount(2, { timeout: 30_000 });
    await sellerPage.getByRole("button", { name: "Terbitkan" }).click();
    await expectToast(sellerPage, "Listing diterbitkan.");
    const view = sellerPage.getByRole("link", { name: "Lihat", exact: true });
    productSlug = ((await view.getAttribute("href")) ?? "").replace("/products/", "");
    expect(productSlug).not.toBe("");
    await shot(sellerPage, "listing-terbit");
  });

  await test.step("pembeli daftar, mencari produk, dan menawar", async () => {
    await registerAndVerify(buyerPage, buyer);
    await addAddress(buyerPage, buyer);
    await buyerPage.goto(`/search?q=${encodeURIComponent(suffix)}`);
    await shot(buyerPage, "hasil-pencarian");
    await buyerPage.getByRole("link", { name: title }).click();
    await expect(buyerPage).toHaveURL(new RegExp(`/products/${productSlug}`));
    await shot(buyerPage, "detail-produk");
    await buyerPage.getByRole("button", { name: "Tawar" }).click();
    await expect(buyerPage).toHaveURL(/\/inbox\//);
    await buyerPage.getByLabel("Nominal tawaran (Rp)").fill("200000");
    await buyerPage.getByRole("button", { name: "Kirim tawaran" }).click();
    await expectToast(buyerPage, "Tawaran terkirim.");
    await expect(buyerPage.getByText("Menunggu", { exact: true })).toBeVisible();
    await shot(buyerPage, "tawaran-terkirim");
  });

  await test.step("penjual menerima tawaran", async () => {
    await sellerPage.goto("/inbox");
    await sellerPage
      .getByRole("link", { name: new RegExp(title) })
      .first()
      .click();
    await sellerPage.getByRole("button", { name: "Terima", exact: true }).click();
    await expect(sellerPage.getByRole("dialog")).toContainText("Terima tawaran ini?");
    await shot(sellerPage, "dialog-terima-tawaran");
    await confirmDialog(sellerPage, "Terima tawaran");
    await expectToast(sellerPage, "Tawaran diterima.");
    await expect(sellerPage.getByText("Diterima", { exact: true }).first()).toBeVisible();
    await shot(sellerPage, "tawaran-diterima");
  });

  await test.step("pembeli checkout dan membayar", async () => {
    await buyerPage.reload();
    await buyerPage.getByRole("link", { name: "Checkout dengan harga ini" }).click();
    await expect(buyerPage.getByRole("heading", { name: "Pembayaran", level: 1 })).toBeVisible();
    await expect(buyerPage.getByText("1 barang (harga nego)")).toBeVisible();
    await expect(buyerPage.getByText("Aman: dana ditahan sampai pesanan selesai")).toBeVisible();
    await shot(buyerPage, "checkout");
    await buyerPage.addInitScript(() => {
      Object.assign(window, {
        snap: { pay: (_token: string, callbacks: { onPending: () => void }) => callbacks.onPending() },
      });
    });
    await buyerPage.evaluate(() => {
      Object.assign(window, {
        snap: { pay: (_token: string, callbacks: { onPending: () => void }) => callbacks.onPending() },
      });
    });
    await buyerPage.getByRole("button", { name: "Bayar sekarang" }).click();
    await expect(buyerPage).toHaveURL(/\/checkout\/success\?order=ORD-/);
    orderNumber = new URL(buyerPage.url()).searchParams.get("order") ?? "";
    await expect(buyerPage.getByRole("heading", { name: "Menunggu pembayaran" })).toBeVisible();
    await buyerPage.goto(`/account/orders/${orderNumber}/invoice`);
    await expect(buyerPage.locator("[data-invoice-stamp='unpaid']")).toHaveText("Belum dibayar");
    await expect(buyerPage.getByText("Bayar sebelum")).toBeVisible();
    await expect(buyerPage.getByRole("button", { name: "Bayar sekarang" })).toBeVisible();
    await buyerPage.goto(`/checkout/success?order=${orderNumber}`);
    await settlePayment(orderNumber);
    await buyerPage.reload();
    await expect(buyerPage.getByRole("heading", { name: "Pembayaran sukses" })).toBeVisible();
    await shot(buyerPage, "pembayaran-sukses");
    await buyerPage.getByRole("link", { name: "Lihat pesanan", exact: true }).click();
    await expect(buyerPage).toHaveURL(new RegExp(`/account/orders/${orderNumber}$`));
    await expect(buyerPage.getByRole("heading", { name: "Pesanan dibayar" })).toBeVisible();
    await expect(buyerPage.locator("[data-step-done='true']")).toHaveCount(1);
    await shot(buyerPage, "pesanan-dibayar");
    await buyerPage.getByRole("button", { name: "Aksi lainnya" }).click();
    await buyerPage.getByRole("link", { name: "Lihat faktur" }).click();
    await expect(buyerPage).toHaveURL(new RegExp(`/account/orders/${orderNumber}/invoice$`));
    await expect(buyerPage.locator("[data-invoice-stamp='paid']")).toHaveText("Lunas");
    await expect(buyerPage.getByRole("button", { name: "Bayar sekarang" })).toHaveCount(0);
    await shot(buyerPage, "faktur-lunas");
    await buyerPage.getByRole("link", { name: "Kembali" }).click();
    await expect(buyerPage).toHaveURL(new RegExp(`/account/orders/${orderNumber}$`));
  });

  await test.step("penjual mengirim pesanan", async () => {
    await sellerPage.goto(`/dashboard/orders/${orderNumber}`);
    await expect(sellerPage.getByRole("heading", { name: "Siap dikirim" })).toBeVisible();
    await sellerPage.getByRole("button", { name: "Kirim pesanan" }).click();
    const shipSheet = sellerPage.getByRole("dialog");
    await shipSheet.getByLabel("Kurir").selectOption({ label: "JNE" });
    await shipSheet.getByLabel("Nomor resi").fill(`JNE${suffix.toUpperCase()}01`);
    await shot(sellerPage, "input-resi");
    await shipSheet.getByRole("button", { name: "Kirim pesanan" }).click();
    await expect(sellerPage.getByRole("heading", { name: "Pesanan dikirim" })).toBeVisible();
    await expect(sellerPage.getByText(`JNE${suffix.toUpperCase()}01`)).toBeVisible();
  });

  await test.step("pembeli konfirmasi terima dan memberi ulasan", async () => {
    await buyerPage.reload();
    await expect(buyerPage.getByRole("heading", { name: "Pesanan dikirim" })).toBeVisible();
    await expect(buyerPage.locator("[data-step-done='true']")).toHaveCount(2);
    await buyerPage.getByRole("button", { name: "Pesanan diterima" }).click();
    await confirmDialog(buyerPage, "Ya, sudah sesuai");
    await expect(buyerPage.getByRole("heading", { name: "Beri ulasan" })).toBeVisible();
    await buyerPage.getByRole("button", { name: "Tulis ulasan" }).click();
    const reviewSheet = buyerPage.getByRole("dialog");
    await expect(reviewSheet.getByText("Ulasan tidak bisa diubah setelah dikirim.")).toBeVisible();
    await reviewSheet.locator("label").filter({ hasText: "5 bintang" }).click();
    await expect(reviewSheet.getByRole("radio", { name: "5 bintang" })).toBeChecked();
    await reviewSheet.getByLabel("Ulasan (opsional)").fill("Barang sesuai deskripsi, penjual ramah.");
    await shot(buyerPage, "ulasan-sheet");
    await reviewSheet.getByRole("button", { name: "Kirim ulasan" }).click();
    await expectToast(buyerPage, "Ulasan terkirim. Terima kasih!");
    await expect(reviewSheet).toHaveCount(0);
    await expect(buyerPage.getByText("Ulasan kamu")).toBeVisible();
    await expect(buyerPage.getByRole("heading", { name: "Pesanan selesai" })).toBeVisible();
    await shot(buyerPage, "ulasan-terkirim");
    await buyerPage.getByRole("button", { name: "Chat penjual" }).click();
    await expect(buyerPage).toHaveURL(/\/inbox\/[0-9a-f-]+$/);
  });

  await test.step("penjual menambah rekening dan menarik saldo", async () => {
    await sellerPage.goto("/account/bank-accounts");
    await sellerPage.getByRole("button", { name: "Tambah rekening" }).click();
    await sellerPage.getByLabel("Bank atau e-wallet").selectOption("bca");
    await sellerPage.getByLabel("Nomor rekening").fill("1234567890");
    await sellerPage.getByLabel("Nama pemilik rekening").fill(seller.name);
    await sellerPage.getByRole("button", { name: "Simpan" }).click();
    await expectToast(sellerPage, "Rekening tersimpan.");
    await expect(sellerPage.getByText("••7890")).toBeVisible();
    await sellerPage.goto("/account/wallet");
    await shot(sellerPage, "wallet");
    await sellerPage.goto("/account/wallet/withdrawals");
    await sellerPage.getByLabel("Nominal penarikan (Rp)").fill("100000");
    await sellerPage.getByRole("button", { name: "Ajukan penarikan" }).click();
    await expect(sellerPage.getByRole("dialog")).toContainText("Rp100.000");
    await shot(sellerPage, "dialog-penarikan");
    await confirmDialog(sellerPage, "Ajukan penarikan");
    await expectToast(sellerPage, /Penarikan diajukan\./);
    await shot(sellerPage, "penarikan-diajukan");
  });

  await test.step("admin memproses dan menyelesaikan penarikan", async () => {
    await loginViaApi(adminContext, admin.email, admin.password);
    const adminPage = await newPage(adminContext);
    await adminPage.goto("/admin/withdrawals");
    await adminPage.getByRole("row").filter({ hasText: seller.email }).getByRole("link").first().click();
    await expect(adminPage).toHaveURL(/\/admin\/withdrawals\/[^/]+$/);
    await adminPage.getByRole("button", { name: "Tandai diproses" }).click();
    await adminPage.getByRole("button", { name: "Tandai diproses" }).last().click();
    await confirmDialog(adminPage, "Tandai diproses");
    await expectToast(adminPage, "Penarikan ditandai diproses.");
    await expect(adminPage.locator("#withdrawal-proof")).toBeVisible();
    await adminPage.locator("#withdrawal-proof").setInputFiles({
      name: "bukti.png",
      mimeType: "image/png",
      buffer: await pngFixture(browser, "Bukti", 120),
    });
    await adminPage.getByRole("button", { name: "Selesaikan dengan bukti transfer" }).click();
    const dialog = adminPage.getByRole("dialog");
    await expect(dialog.getByRole("button", { name: "Selesaikan dengan bukti transfer" })).toBeDisabled();
    await dialog.getByRole("textbox").fill("SELESAI");
    await shot(adminPage, "dialog-ketik-konfirmasi");
    await confirmDialog(adminPage, "Selesaikan dengan bukti transfer");
    await expectToast(adminPage, "Penarikan ditandai selesai.");
    await expect(adminPage.getByText("Lihat bukti")).toBeVisible();
    await shot(adminPage, "admin-penarikan-selesai");
  });

  await test.step("penjual melihat penarikan selesai", async () => {
    await sellerPage.goto("/account/wallet/withdrawals");
    await expect(sellerPage.getByText("Lihat bukti transfer")).toBeVisible();
    await shot(sellerPage, "penarikan-selesai");
  });

  await Promise.all([sellerContext.close(), buyerContext.close(), adminContext.close()]);
});
