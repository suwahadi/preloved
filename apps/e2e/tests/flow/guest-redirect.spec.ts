import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { demo } from "../../support/config";
import { uniqueSuffix } from "../../support/fixtures";
import { waitForLink } from "../../support/mail";
import { apiCall } from "../../support/session";
import { expectToast } from "../../support/ui";

const shotDir = join(import.meta.dirname, "../../screenshots/redirect");

type ProductCard = { id: string; slug: string; status: string; title: string };

async function activeProduct(page: Page): Promise<ProductCard> {
  const result = await apiCall<{ data: ProductCard[] }>(page.request, "GET", "/search?sort=newest");
  const product = result.data.find((item) => item.status === "active");
  if (!product) throw new Error("tidak ada produk aktif");
  return product;
}

async function shot(page: Page, name: string): Promise<void> {
  mkdirSync(shotDir, { recursive: true });
  await page.screenshot({ path: join(shotDir, `${name}.png`), fullPage: true });
}

test.describe.configure({ mode: "serial" });

test("tamu klik Beli, daftar, verifikasi email, lalu kembali ke checkout", async ({ page }) => {
  const suffix = uniqueSuffix();
  const email = `tamu-${suffix}@e2e.preloved.test`;
  const product = await activeProduct(page);
  const checkoutPath = `/checkout?product=${product.id}`;

  await page.goto(`/products/${product.slug}`);
  await page.getByRole("link", { name: "Beli sekarang" }).click();
  await expect(page).toHaveURL(`/login?next=${encodeURIComponent(checkoutPath)}`);

  await page.getByRole("main").getByRole("link", { name: "Daftar", exact: true }).click();
  await expect(page).toHaveURL(`/register?next=${encodeURIComponent(checkoutPath)}`);
  await page.getByLabel("Nama lengkap").fill(`Tamu E2E ${suffix}`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(`Preloved-tamu-${suffix}!`);
  await page.getByLabel(/Saya menyetujui/).check();
  await page.getByLabel("Saya berusia 17 tahun ke atas.").check();
  await page.getByRole("button", { name: "Daftar", exact: true }).click();

  await expect(page).toHaveURL(checkoutPath);
  await expect(page.getByText(/Verifikasi email kamu dulu untuk melanjutkan pembelian/)).toBeVisible();
  await shot(page, "01-checkout-belum-verifikasi");

  const link = await waitForLink(email, "/verify-email");
  await page.goto(link);
  await expect(page.getByText("Email kamu sudah terverifikasi.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Lanjutkan" })).toHaveAttribute("href", checkoutPath);
  await expect(page.getByText(/Mengarahkan kembali dalam \d detik/)).toBeVisible();
  await shot(page, "02-verifikasi-hitung-mundur");

  await expect(page).toHaveURL(checkoutPath, { timeout: 10_000 });
  await expect(page.getByRole("heading", { name: "Pembayaran", level: 1 })).toBeVisible();
  await expect(page.getByText(/Verifikasi email kamu dulu/)).toHaveCount(0);
  await shot(page, "03-checkout-setelah-verifikasi");
});

test("tamu klik wishlist, masuk, lalu aksi wishlist berjalan otomatis", async ({ page }) => {
  const product = await activeProduct(page);
  const productPath = `/products/${product.slug}`;

  await page.goto(productPath);
  await expect(page.getByRole("banner").getByRole("link", { name: "Masuk" })).toHaveAttribute(
    "href",
    `/login?next=${encodeURIComponent(productPath)}`,
  );

  await page.getByRole("button", { name: "Simpan ke wishlist" }).first().click();
  const intentPath = `${productPath}?intent=favorite&intent_id=${product.id}`;
  await expect(page).toHaveURL(`/login?next=${encodeURIComponent(intentPath)}`);

  await page.getByLabel("Email").fill(demo.buyerEmail);
  await page.getByLabel("Password", { exact: true }).fill(demo.password);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();

  await expectToast(page, "Produk ditambahkan ke wishlist.");
  await expect(page).toHaveURL(productPath);
  await expect(page.getByRole("button", { name: "Hapus dari wishlist" }).first()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await shot(page, "04-wishlist-otomatis");

  await apiCall(page.request, "DELETE", `/users/me/favorites/${product.id}`);
});
