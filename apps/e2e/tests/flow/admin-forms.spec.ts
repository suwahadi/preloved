import { expect, test } from "@playwright/test";
import { admin } from "../../support/config";
import { loginViaApi } from "../../support/session";
import { waitForContent } from "../../support/ui";

test.use({ viewport: { width: 1280, height: 900 } });

test("dokumen legal: pratinjau draf tanpa simpan dan link halaman publik di tab baru", async ({
  page,
  context,
}) => {
  await loginViaApi(context, admin.email, admin.password);
  await page.goto("/admin/legal");
  await waitForContent(page);

  const editor = page.locator("#legal-content");
  await expect(editor).toBeVisible();
  const border = await editor.evaluate((element) => getComputedStyle(element).borderTopWidth);
  expect(border).toBe("1px");

  await editor.fill("# Judul draf\n\nParagraf **penting** untuk dicek.\n\n1. Poin satu\n2. Poin dua");
  await expect(page.getByText("73 karakter")).toBeVisible();

  const previewTab = page.getByRole("tab", { name: "Pratinjau" });
  await previewTab.click();
  await expect(previewTab).toHaveAttribute("aria-selected", "true");
  await expect(editor).toBeHidden();
  const panel = page.getByRole("tabpanel", { name: "Pratinjau" });
  await expect(panel.getByRole("heading", { name: "Syarat & Ketentuan" })).toBeVisible();
  await expect(panel.getByRole("heading", { name: "Judul draf" })).toBeVisible();
  await expect(panel.locator("strong", { hasText: "penting" })).toBeVisible();
  await expect(panel.getByRole("listitem")).toHaveCount(2);
  await expect(panel.getByText("Draf, belum diterbitkan")).toBeVisible();

  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("tab", { name: "Tulis" })).toBeFocused();
  await expect(editor).toBeVisible();
  await expect(editor).toHaveValue(/Judul draf/);

  const publicLink = page.getByRole("link", { name: "Lihat halaman publik", exact: true });
  await expect(publicLink).toHaveAttribute("href", "/terms");
  await expect(publicLink).toHaveAttribute("target", "_blank");
  const [popup] = await Promise.all([page.waitForEvent("popup"), publicLink.click()]);
  await popup.waitForLoadState();
  await expect(popup).toHaveURL(/\/terms$/);
  await expect(popup.getByRole("heading", { level: 1, name: "Syarat & Ketentuan" })).toBeVisible();
  await popup.close();

  const historyLinks = page.getByRole("link", { name: /Lihat halaman publik .* \(tab baru\)/ });
  await expect(historyLinks).toHaveCount(3);
});

test("kata terlarang: tombol sejajar input dan kata baru masuk tabel", async ({ page, context }) => {
  await loginViaApi(context, admin.email, admin.password);
  await page.goto("/admin/keywords");
  await waitForContent(page);

  const input = page.getByLabel("Kata", { exact: true });
  const button = page.getByRole("button", { name: "Tambah kata" });
  await expect(button).toBeDisabled();

  const inputBox = await input.boundingBox();
  const buttonBox = await button.boundingBox();
  if (!inputBox || !buttonBox) throw new Error("Elemen form tidak terlihat");
  expect(Math.abs(inputBox.y - buttonBox.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(inputBox.height - buttonBox.height)).toBeLessThanOrEqual(1);

  await input.fill("kwtesta");
  await button.click();
  await expect(page.getByRole("cell", { name: "kwtesta" })).toBeVisible();
  await expect(input).toHaveValue("");
});
