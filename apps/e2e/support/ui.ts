import { expect, type Page } from "@playwright/test";

export async function confirmDialog(page: Page, action: string, word?: string): Promise<void> {
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  if (word) await dialog.getByRole("textbox").fill(word);
  await dialog.getByRole("button", { name: action, exact: true }).click();
  await expect(dialog).toBeHidden();
}

export async function expectToast(page: Page, text: string | RegExp): Promise<void> {
  await expect(page.getByRole("region", { name: "Pemberitahuan" }).getByText(text)).toBeVisible();
}
