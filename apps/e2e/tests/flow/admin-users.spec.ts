import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { type Browser, type BrowserContext, expect, type Page, test } from "@playwright/test";
import { admin, urls } from "../../support/config";
import { uniqueSuffix } from "../../support/fixtures";
import { emailsFor } from "../../support/mail";
import { type ApiEnvelope, apiCall, loginViaApi } from "../../support/session";
import { confirmDialog, expectToast, waitForContent } from "../../support/ui";

const shotDir = join(import.meta.dirname, "../../screenshots/admin-users");

async function shot(page: Page, name: string, fullPage = false): Promise<void> {
  mkdirSync(shotDir, { recursive: true });
  await page.screenshot({ path: join(shotDir, `${name}.png`), fullPage });
}

async function adminContext(browser: Browser, width: number): Promise<BrowserContext> {
  const context = await browser.newContext({ viewport: { width, height: width < 640 ? 844 : 900 } });
  await loginViaApi(context, admin.email, admin.password);
  return context;
}

async function horizontalOverflow(page: Page): Promise<number> {
  return page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
}

test("admin memverifikasi email dan mengubah password pengguna", async ({ browser }) => {
  const suffix = uniqueSuffix();
  const member = {
    name: `Uji Admin ${suffix}`,
    email: `uji-admin-${suffix}@e2e.preloved.test`,
    password: "Password-Lama-E2E-2026",
    next: "Password-Baru-E2E-2026",
  };
  const memberContext = await browser.newContext();
  await apiCall(memberContext.request, "POST", "/auth/register", {
    name: member.name,
    email: member.email,
    password: member.password,
    accept_terms: true,
    age_confirmed: true,
    turnstile_token: "e2e-turnstile",
  });
  const before = await apiCall<ApiEnvelope<{ flags: { email_verified: boolean } }>>(
    memberContext.request,
    "GET",
    "/auth/me",
  );
  expect(before.data.flags.email_verified).toBe(false);

  const context = await adminContext(browser, 1280);
  const page = await context.newPage();
  await page.goto("/admin/users");
  await waitForContent(page);
  const filters = page.getByRole("form", { name: "Filter" });
  await filters.getByLabel("Cari", { exact: true }).fill(member.email);
  await filters.getByRole("button", { name: "Cari", exact: true }).click();
  await expect(page).toHaveURL(`/admin/users?q=${encodeURIComponent(member.email)}`);
  await page.locator("main table").getByRole("link", { name: member.name }).click();
  await expect(page.getByRole("heading", { level: 1, name: member.name })).toBeVisible();

  await page.getByRole("button", { name: "Verifikasi email", exact: true }).click();
  await confirmDialog(page, "Verifikasi email");
  await expectToast(page, "Email pengguna terverifikasi.");
  await expect(page.getByRole("button", { name: "Verifikasi email", exact: true })).toBeHidden();
  const after = await apiCall<ApiEnvelope<{ flags: { email_verified: boolean } }>>(
    memberContext.request,
    "GET",
    "/auth/me",
  );
  expect(after.data.flags.email_verified).toBe(true);

  await page.locator("summary", { hasText: "Ubah password" }).click();
  await page.getByLabel("Password baru", { exact: true }).fill(member.next);
  await page.getByLabel("Ulangi password baru").fill(`${member.next}x`);
  await page.getByRole("button", { name: "Ubah password", exact: true }).click();
  await expect(page.getByText("Password tidak sama.")).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByLabel("Ulangi password baru").fill(member.next);
  await shot(page, "01-ubah-password-desktop", true);
  await page.getByRole("button", { name: "Ubah password", exact: true }).click();
  await confirmDialog(page, "Ubah password");
  await expectToast(page, "Password pengguna diubah.");
  await expect(page.getByLabel("Password baru", { exact: true })).toHaveValue("");

  const sessionGone = await memberContext.request.get(`${urls.api}/api/v1/auth/me`);
  expect(sessionGone.status()).toBe(401);
  const fresh = await browser.newContext();
  await expect(loginViaApi(fresh, member.email, member.password)).rejects.toThrow(/401/);
  await loginViaApi(fresh, member.email, member.next);
  await expect
    .poll(async () => (await emailsFor(member.email)).map((email) => email.subject))
    .toContain("Password kamu diubah oleh admin");

  await page.goto("/admin/audit-logs?action=user.password_set");
  await waitForContent(page);
  await expect(page.locator("main table").getByText("user.password_set").first()).toBeVisible();

  await Promise.all([fresh.close(), memberContext.close(), context.close()]);
});

test("filter Pengguna: satu kartu dengan dropdown di desktop dan mobile", async ({ browser }) => {
  for (const width of [1280, 390]) {
    const context = await adminContext(browser, width);
    const page = await context.newPage();
    await page.goto("/admin/users");
    await waitForContent(page);
    await expect(page.getByRole("navigation", { name: "Status" })).toHaveCount(0);
    const form = page.getByRole("form", { name: "Filter" });
    const search = form.getByLabel("Cari", { exact: true });
    const status = form.getByRole("combobox", { name: "Status" });
    const role = form.getByRole("combobox", { name: "Peran" });
    const button = form.getByRole("button", { name: "Cari", exact: true });
    const [searchBox, statusBox, roleBox, buttonBox] = await Promise.all([
      search.boundingBox(),
      status.boundingBox(),
      role.boundingBox(),
      button.boundingBox(),
    ]);
    expect(searchBox && statusBox && roleBox && buttonBox).toBeTruthy();
    if (searchBox && statusBox && roleBox && buttonBox) {
      expect(Math.abs(statusBox.y - roleBox.y)).toBeLessThan(1);
      expect(Math.abs(statusBox.width - roleBox.width)).toBeLessThan(1);
      if (width >= 1024) {
        expect(Math.abs(searchBox.y - statusBox.y)).toBeLessThan(1);
        expect(Math.abs(buttonBox.y + buttonBox.height - (statusBox.y + statusBox.height))).toBeLessThan(1);
      } else {
        expect(statusBox.y).toBeGreaterThan(searchBox.y + searchBox.height);
        expect(buttonBox.y).toBeGreaterThan(statusBox.y + statusBox.height);
        expect(Math.abs(buttonBox.width - searchBox.width)).toBeLessThan(1);
      }
    }
    expect(await horizontalOverflow(page)).toBeLessThanOrEqual(0);
    await shot(page, `02-filter-${width < 640 ? "mobile" : "desktop"}`);

    await status.selectOption({ label: "Aktif" });
    await expect(page).toHaveURL("/admin/users?status=active");
    await role.selectOption({ label: "Admin" });
    await expect(page).toHaveURL("/admin/users?status=active&role=admin");
    await expect(
      page.getByRole("form", { name: "Filter" }).getByRole("combobox", { name: "Peran" }),
    ).toHaveValue("admin");
    await page.getByRole("form", { name: "Filter" }).getByRole("combobox", { name: "Status" }).selectOption({
      label: "Semua",
    });
    await expect(page).toHaveURL("/admin/users?role=admin");
    await context.close();
  }
});
