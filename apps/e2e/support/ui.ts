import { expect, type Page } from "@playwright/test";

export async function confirmDialog(page: Page, action: string, word?: string): Promise<void> {
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  if (word) await dialog.getByRole("textbox").fill(word);
  await expectEqualButtons(page);
  await dialog.getByRole("button", { name: action, exact: true }).click();
  await expect(dialog).toBeHidden();
}

export async function waitForContent(page: Page): Promise<void> {
  await expect(page.locator("[data-skeleton]")).toHaveCount(0);
}

export async function expectEqualButtons(page: Page): Promise<void> {
  const buttons = page.getByRole("dialog").locator("[data-dialog-actions]").getByRole("button");
  await expect(buttons).toHaveCount(2);
  await expect
    .poll(async () => {
      const [first, second] = await Promise.all([buttons.nth(0).boundingBox(), buttons.nth(1).boundingBox()]);
      if (!first || !second) return Number.POSITIVE_INFINITY;
      return Math.max(Math.abs(first.width - second.width), Math.abs(first.y - second.y));
    })
    .toBeLessThanOrEqual(1);
}

export async function expectToast(page: Page, text: string | RegExp): Promise<void> {
  await expect(page.getByRole("region", { name: "Pemberitahuan" }).getByText(text)).toBeVisible();
}
