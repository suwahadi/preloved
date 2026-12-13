import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type Browser, type BrowserContext, devices, expect, type Page, test } from "@playwright/test";
import { admin, demo, urls } from "../../support/config";
import { apiCall, loginViaApi } from "../../support/session";

type Role = "guest" | "buyer" | "seller" | "admin";
type Viewport = "desktop" | "mobile";
type AuditPage = { name: string; path: string; role: Role; expectedStatus?: number };
type Finding = { page: string; viewport: Viewport; kind: string; detail: string };
type List<T> = { data: T[] };

const outputDir = join(import.meta.dirname, "../../screenshots");
const viewports: Record<Viewport, Parameters<Browser["newContext"]>[0]> = {
  desktop: { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 },
  mobile: { ...devices["Pixel 7"] },
};
const credentials: Record<Exclude<Role, "guest">, { email: string; password: string }> = {
  buyer: { email: demo.buyerEmail, password: demo.password },
  seller: { email: demo.sellerEmail, password: demo.password },
  admin: { email: admin.email, password: admin.password },
};

type SessionState = Awaited<ReturnType<BrowserContext["storageState"]>>;
const sessions = new Map<Exclude<Role, "guest">, SessionState>();

async function contextFor(browser: Browser, viewport: Viewport, role: Role): Promise<BrowserContext> {
  const options = { ...viewports[viewport], locale: "id-ID", timezoneId: "Asia/Jakarta" };
  if (role === "guest") return browser.newContext(options);
  const saved = sessions.get(role);
  if (saved) return browser.newContext({ ...options, storageState: saved });
  const context = await browser.newContext(options);
  await loginViaApi(context, credentials[role].email, credentials[role].password);
  sessions.set(role, await context.storageState());
  return context;
}

function first<T>(items: T[] | undefined): T | undefined {
  return items?.[0];
}

async function discoverPages(browser: Browser): Promise<AuditPage[]> {
  const adminContext = await contextFor(browser, "desktop", "admin");
  const buyerContext = await contextFor(browser, "desktop", "buyer");
  const sellerContext = await contextFor(browser, "desktop", "seller");
  const adminApi = adminContext.request;
  const product = first((await apiCall<List<{ slug: string }>>(adminApi, "GET", "/search?limit=1")).data);
  const productDetail = product
    ? await apiCall<{ data: { seller: { username: string } } }>(adminApi, "GET", `/products/${product.slug}`)
    : undefined;
  const brand = first((await apiCall<List<{ slug: string }>>(adminApi, "GET", "/brands")).data);
  const category = first((await apiCall<List<{ slug: string }>>(adminApi, "GET", "/categories")).data);
  const buyerOrder = first(
    (await apiCall<List<{ order_number: string }>>(buyerContext.request, "GET", "/orders?role=buying")).data,
  );
  const sellerOrder = first(
    (await apiCall<List<{ order_number: string }>>(sellerContext.request, "GET", "/orders?role=selling"))
      .data,
  );
  const sellerProduct = first(
    (await apiCall<List<{ id: string }>>(sellerContext.request, "GET", "/users/me/products")).data,
  );
  const conversation = first(
    (await apiCall<List<{ id: string }>>(buyerContext.request, "GET", "/conversations")).data,
  );
  const adminOrder = first(
    (await apiCall<List<{ order_number: string }>>(adminApi, "GET", "/admin/orders")).data,
  );
  const adminUser = first(
    (await apiCall<List<{ id: string }>>(adminApi, "GET", "/admin/users?role=user")).data,
  );
  const withdrawal = first((await apiCall<List<{ id: string }>>(adminApi, "GET", "/admin/withdrawals")).data);
  const dispute = first((await apiCall<List<{ id: string }>>(adminApi, "GET", "/admin/disputes")).data);
  const report = first((await apiCall<List<{ id: string }>>(adminApi, "GET", "/admin/reports")).data);
  await Promise.all([adminContext.close(), buyerContext.close(), sellerContext.close()]);

  const pages: Array<AuditPage | false | undefined> = [
    { name: "home", path: "/", role: "guest" },
    { name: "search", path: "/search", role: "guest" },
    { name: "search-query", path: "/search?q=jaket", role: "guest" },
    { name: "search-empty", path: "/search?q=zzzzqqq", role: "guest" },
    product && { name: "product", path: `/products/${product.slug}`, role: "guest" },
    product && { name: "product-buyer", path: `/products/${product.slug}`, role: "buyer" },
    productDetail && {
      name: "seller",
      path: `/sellers/${productDetail.data.seller.username}`,
      role: "guest",
    },
    brand && { name: "brand", path: `/brands/${brand.slug}`, role: "guest" },
    category && { name: "category", path: `/categories/${category.slug}`, role: "guest" },
    { name: "not-found", path: "/products/tidak-ada-produk-ini", role: "guest", expectedStatus: 404 },
    { name: "login", path: "/login", role: "guest" },
    { name: "welcome", path: "/welcome", role: "guest" },
    { name: "register", path: "/register", role: "guest" },
    { name: "forgot-password", path: "/forgot-password", role: "guest" },
    { name: "reset-password", path: "/reset-password?token=invalid-token-value", role: "guest" },
    {
      name: "verify-email",
      path: "/verify-email?token=invalid-token-value",
      role: "guest",
      expectedStatus: 400,
    },
    { name: "terms", path: "/terms", role: "guest" },
    { name: "privacy", path: "/privacy", role: "guest" },
    { name: "prohibited-items", path: "/prohibited-items", role: "guest" },
    { name: "account", path: "/account", role: "buyer" },
    { name: "account-profile", path: "/account/profile", role: "buyer" },
    { name: "account-security", path: "/account/security", role: "buyer" },
    { name: "account-addresses", path: "/account/addresses", role: "buyer" },
    { name: "account-notifications", path: "/account/notifications", role: "buyer" },
    { name: "account-wishlist", path: "/account/wishlist", role: "buyer" },
    { name: "account-settings", path: "/account/settings", role: "buyer" },
    { name: "account-following", path: "/account/following", role: "buyer" },
    { name: "account-blocked", path: "/account/blocked-users", role: "buyer" },
    { name: "account-orders", path: "/account/orders", role: "buyer" },
    buyerOrder && {
      name: "account-order",
      path: `/account/orders/${buyerOrder.order_number}`,
      role: "buyer",
    },
    buyerOrder && {
      name: "account-order-invoice",
      path: `/account/orders/${buyerOrder.order_number}/invoice`,
      role: "buyer",
    },
    { name: "account-delete", path: "/account/delete", role: "buyer" },
    { name: "notifications", path: "/notifications", role: "buyer" },
    { name: "inbox", path: "/inbox", role: "buyer" },
    conversation && { name: "inbox-thread", path: `/inbox/${conversation.id}`, role: "buyer" },
    { name: "wallet", path: "/account/wallet", role: "seller" },
    { name: "wallet-withdrawals", path: "/account/wallet/withdrawals", role: "seller" },
    { name: "bank-accounts", path: "/account/bank-accounts", role: "seller" },
    { name: "dashboard", path: "/dashboard", role: "seller" },
    { name: "dashboard-products", path: "/dashboard/products", role: "seller" },
    { name: "dashboard-product-new", path: "/dashboard/products/new", role: "seller" },
    sellerProduct && {
      name: "dashboard-product-edit",
      path: `/dashboard/products/${sellerProduct.id}/edit`,
      role: "seller",
    },
    { name: "dashboard-orders", path: "/dashboard/orders", role: "seller" },
    sellerOrder && {
      name: "dashboard-order",
      path: `/dashboard/orders/${sellerOrder.order_number}`,
      role: "seller",
    },
    { name: "dashboard-reviews", path: "/dashboard/reviews", role: "seller" },
    { name: "dashboard-vacation", path: "/dashboard/vacation", role: "seller" },
    { name: "admin", path: "/admin", role: "admin" },
    { name: "admin-orders", path: "/admin/orders", role: "admin" },
    adminOrder && { name: "admin-order", path: `/admin/orders/${adminOrder.order_number}`, role: "admin" },
    { name: "admin-users", path: "/admin/users", role: "admin" },
    adminUser && { name: "admin-user", path: `/admin/users/${adminUser.id}`, role: "admin" },
    { name: "admin-products", path: "/admin/products", role: "admin" },
    { name: "admin-withdrawals", path: "/admin/withdrawals", role: "admin" },
    withdrawal && { name: "admin-withdrawal", path: `/admin/withdrawals/${withdrawal.id}`, role: "admin" },
    { name: "admin-disputes", path: "/admin/disputes", role: "admin" },
    dispute && { name: "admin-dispute", path: `/admin/disputes/${dispute.id}`, role: "admin" },
    { name: "admin-reports", path: "/admin/reports", role: "admin" },
    report && { name: "admin-report", path: `/admin/reports/${report.id}`, role: "admin" },
    { name: "admin-reviews", path: "/admin/reviews", role: "admin" },
    { name: "admin-reconciliation", path: "/admin/reconciliation", role: "admin" },
    { name: "admin-categories", path: "/admin/categories", role: "admin" },
    { name: "admin-brands", path: "/admin/brands", role: "admin" },
    { name: "admin-sizes", path: "/admin/sizes", role: "admin" },
    { name: "admin-colors", path: "/admin/colors", role: "admin" },
    { name: "admin-styles", path: "/admin/styles", role: "admin" },
    { name: "admin-keywords", path: "/admin/keywords", role: "admin" },
    { name: "admin-settings", path: "/admin/settings", role: "admin" },
    { name: "admin-hero-slides", path: "/admin/hero-slides", role: "admin" },
    { name: "admin-legal", path: "/admin/legal", role: "admin" },
    { name: "admin-exports", path: "/admin/exports", role: "admin" },
    { name: "admin-audit-logs", path: "/admin/audit-logs", role: "admin" },
  ];
  return pages.filter((page): page is AuditPage => Boolean(page));
}

async function inspect(page: Page, entry: AuditPage, viewport: Viewport, findings: Finding[]): Promise<void> {
  const messages: string[] = [];
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const expected =
      entry.expectedStatus !== undefined && message.text().includes(`status of ${entry.expectedStatus}`);
    if (!expected) messages.push(message.text());
  });
  page.on("pageerror", (error) => messages.push(`pageerror: ${error.message}`));
  page.on("requestfailed", (request) => {
    const failure = request.failure()?.errorText ?? "";
    if (!failure.includes("ERR_ABORTED")) messages.push(`requestfailed: ${request.url()} ${failure}`);
  });
  const response = await page.goto(entry.path, { waitUntil: "load", timeout: 30_000 });
  await page.waitForLoadState("networkidle", { timeout: 3_000 }).catch(() => undefined);
  await page.evaluate(async () => {
    for (const image of Array.from(document.images)) image.loading = "eager";
    const pending = Array.from(document.images)
      .filter((image) => !image.complete)
      .map((image) => new Promise((resolve) => image.addEventListener("loadend", resolve, { once: true })));
    await Promise.race([Promise.all(pending), new Promise((resolve) => setTimeout(resolve, 4_000))]);
  });
  const status = response?.status() ?? 0;
  if (status >= 500) findings.push({ page: entry.name, viewport, kind: "status", detail: String(status) });
  const overflow = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const offenders: string[] = [];
    for (const element of document.querySelectorAll<HTMLElement>("body *")) {
      const rect = element.getBoundingClientRect();
      if (rect.right > width + 1 && rect.width > 0 && getComputedStyle(element).position !== "fixed") {
        offenders.push(`${element.tagName.toLowerCase()}.${element.className.toString().slice(0, 60)}`);
      }
      if (offenders.length >= 3) break;
    }
    return document.documentElement.scrollWidth > width + 1 ? offenders : [];
  });
  if (overflow.length > 0) {
    findings.push({ page: entry.name, viewport, kind: "horizontal-overflow", detail: overflow.join(" | ") });
  }
  if (viewport === "mobile") {
    const wideTables = await page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      return Array.from(document.querySelectorAll("main table"))
        .map((table) => Math.round(table.getBoundingClientRect().width))
        .filter((tableWidth) => tableWidth > width);
    });
    if (wideTables.length > 0) {
      findings.push({ page: entry.name, viewport, kind: "wide-table", detail: wideTables.join(", ") });
    }
  }
  for (const message of messages)
    findings.push({ page: entry.name, viewport, kind: "console", detail: message });
  await page.screenshot({ path: join(outputDir, viewport, `${entry.name}.png`), fullPage: true });
}

let discovered: AuditPage[] = [];

test.beforeAll(async ({ browser }) => {
  discovered = await discoverPages(browser);
});

for (const viewport of Object.keys(viewports) as Viewport[]) {
  for (const role of ["guest", "buyer", "seller", "admin"] as Role[]) {
    test(`audit halaman ${role} di ${viewport}`, async ({ browser }) => {
      mkdirSync(join(outputDir, viewport), { recursive: true });
      const findings: Finding[] = [];
      const context = await contextFor(browser, viewport, role);
      for (const entry of discovered.filter((item) => item.role === role)) {
        const page = await context.newPage();
        await inspect(page, entry, viewport, findings);
        await page.close();
      }
      await context.close();
      writeFileSync(
        join(outputDir, `findings-${viewport}-${role}.json`),
        JSON.stringify({ base: urls.web, findings }, null, 2),
      );
      expect(findings, JSON.stringify(findings, null, 2)).toEqual([]);
    });
  }
}
