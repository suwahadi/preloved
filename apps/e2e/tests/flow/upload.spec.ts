import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { demo } from "../../support/config";
import { pngFixture } from "../../support/fixtures";
import { loginViaApi } from "../../support/session";

const shotDir = join(import.meta.dirname, "../../screenshots/upload");

async function shot(page: Page, name: string): Promise<void> {
  mkdirSync(shotDir, { recursive: true });
  await page.screenshot({ path: join(shotDir, `${name}.png`), fullPage: true });
}

test("foto di form buat produk divalidasi, dikecilkan, dan dibatasi tanpa diam-diam", async ({
  page,
  context,
  browser,
}) => {
  await loginViaApi(context, demo.sellerEmail, demo.password);
  await page.goto("/dashboard/products/new");
  const input = page.locator("input[type=file]").first();
  await input.setInputFiles([
    { name: "biasa.png", mimeType: "image/png", buffer: await pngFixture(browser, "Biasa", 200) },
    {
      name: "kecil.png",
      mimeType: "image/png",
      buffer: await pngFixture(browser, "K", 20, { width: 120, height: 120 }),
    },
    { name: "catatan.txt", mimeType: "text/plain", buffer: Buffer.from("bukan gambar") },
    {
      name: "besar.png",
      mimeType: "image/png",
      buffer: await pngFixture(browser, "Besar", 120, { width: 3000, height: 2250 }),
    },
  ]);

  const issues = page.getByRole("alert").filter({ hasText: "kecil.png" });
  await expect(issues).toContainText("kecil.png: gambar minimal 300 piksel di setiap sisi.");
  await expect(issues).toContainText("catatan.txt: format tidak didukung. Pakai JPG, PNG, atau WebP.");
  await expect(page.getByRole("img", { name: "biasa.png" })).toBeVisible();
  const large = page.getByRole("img", { name: "besar.png" });
  await expect(large).toBeVisible();
  await expect
    .poll(() => large.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight]))
    .toEqual([2000, 1500]);
  await expect(page.getByText("2/10 foto dipilih")).toBeVisible();
  await shot(page, "pilihan-dan-validasi");

  const many = await Promise.all(
    Array.from({ length: 10 }, async (_, index) => ({
      name: `tambahan-${index + 1}.png`,
      mimeType: "image/png",
      buffer: await pngFixture(browser, `T${index + 1}`, index * 30),
    })),
  );
  await input.setInputFiles(many);
  await expect(page.getByRole("alert").filter({ hasText: "tidak ditambahkan" })).toContainText(
    "2 foto tidak ditambahkan karena melebihi batas 10 foto.",
  );
  await expect(page.getByText("10/10 foto dipilih")).toBeVisible();
  await expect(page.getByRole("button", { name: "Tambah foto" })).toBeDisabled();

  await page.getByRole("button", { name: "Hapus biasa.png dari pilihan" }).click();
  await expect(page.getByText("9/10 foto dipilih")).toBeVisible();
  await expect(page.getByRole("button", { name: "Tambah foto" })).toBeEnabled();
  await shot(page, "batas-foto");
});
