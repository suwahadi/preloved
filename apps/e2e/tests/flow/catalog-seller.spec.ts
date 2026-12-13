import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { demo } from "../../support/config";
import { apiCall, loginViaApi } from "../../support/session";

const shotDir = join(import.meta.dirname, "../../screenshots/catalog-seller");
const conditions = ["Baru dengan tag", "Baru tanpa tag", "Sangat baik", "Baik", "Cukup"];

type SearchItem = {
  slug: string;
  status: string;
  original_price: number | null;
  seller: { username: string };
};
type Seller = {
  username: string;
  name: string;
  city: string | null;
  follower_count: number;
  active_listing_count: number;
};

async function shot(page: Page, name: string, fullPage = true): Promise<void> {
  mkdirSync(shotDir, { recursive: true });
  await page.screenshot({ path: join(shotDir, `${name}.png`), fullPage });
}

async function activeWithStrike(page: Page): Promise<SearchItem> {
  const result = await apiCall<{ data: SearchItem[] }>(page.request, "GET", "/search?sort=newest&limit=60");
  const item = result.data.find((product) => product.status === "active" && product.original_price !== null);
  if (!item) throw new Error("tidak ada produk aktif dengan harga coret");
  return item;
}

async function seller(page: Page, username: string): Promise<Seller> {
  return (await apiCall<{ data: Seller }>(page.request, "GET", `/sellers/${username}`)).data;
}

async function centerY(locator: Locator): Promise<number> {
  const box = await locator.boundingBox();
  if (!box) throw new Error("elemen tidak terlihat");
  return box.y + box.height / 2;
}

async function expectSimpleCards(page: Page): Promise<void> {
  const cards = page.locator("main article");
  await expect(cards.first()).toBeVisible();
  const total = await cards.count();
  for (let index = 0; index < Math.min(total, 8); index += 1) {
    const card = cards.nth(index);
    const info = card.locator("[data-card-prices]").locator("..");
    await expect(info.locator(":scope > *")).toHaveCount(3);
    await expect(info.locator(":scope > h3")).toHaveCount(1);
    const cardBox = await card.boundingBox();
    const heartBox = await card.getByRole("button", { name: /wishlist/ }).boundingBox();
    expect(cardBox && heartBox).toBeTruthy();
    if (cardBox && heartBox) {
      expect(heartBox.y - cardBox.y).toBeLessThan(16);
      expect(cardBox.x + cardBox.width - (heartBox.x + heartBox.width)).toBeLessThan(16);
    }
    const condition = ((await card.locator("[data-card-condition]").textContent()) ?? "").trim();
    expect(conditions).toContain(condition);
    const prices = card.locator("[data-card-prices]");
    const strike = prices.locator("s");
    if ((await strike.count()) > 0) {
      const priceBox = await prices.locator("span").first().boundingBox();
      const strikeBox = await strike.boundingBox();
      expect(priceBox && strikeBox).toBeTruthy();
      if (priceBox && strikeBox)
        expect(Math.abs(priceBox.y + priceBox.height - (strikeBox.y + strikeBox.height))).toBeLessThan(4);
    }
  }
}

test("kartu produk ringkas: harga dan harga coret sebaris, judul, kondisi", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/search");
  await expectSimpleCards(page);
  await shot(page, "01-kartu-desktop", false);

  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto("/search");
  await expectSimpleCards(page);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await shot(page, "02-kartu-mobile", false);
});

test("aksi detail produk: ikon Beli dan Tawar, wishlist dan bagikan rata kanan di mobile", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  await context.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
  });
  const page = await context.newPage();
  const result = await apiCall<{ data: SearchItem[] }>(page.request, "GET", "/search?sort=newest&limit=60");
  let slug: string | null = null;
  for (const item of result.data.filter((product) => product.status === "active")) {
    const detail = await apiCall<{ data: { is_negotiable: boolean; seller: { on_vacation: boolean } } }>(
      page.request,
      "GET",
      `/products/${item.slug}`,
    );
    if (detail.data.is_negotiable && !detail.data.seller.on_vacation) {
      slug = item.slug;
      break;
    }
  }
  if (!slug) throw new Error("tidak ada produk aktif yang bisa ditawar");
  await page.goto(`/products/${slug}`);

  await expect(
    page.getByRole("link", { name: "Beli sekarang" }).locator("svg.lucide-shopping-bag"),
  ).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Tawar" }).locator("svg.lucide-handshake")).toHaveCount(1);

  const quick = page.locator("[data-product-quick-actions]");
  const heart = quick.getByRole("button", { name: /wishlist/ });
  const share = quick.getByRole("button", { name: "Bagikan" });
  const heartBox = await heart.boundingBox();
  const shareBox = await share.boundingBox();
  const mainBox = await page.getByRole("link", { name: "Beli sekarang" }).boundingBox();
  expect(heartBox && shareBox && mainBox).toBeTruthy();
  if (heartBox && shareBox && mainBox) {
    expect(shareBox.x).toBeGreaterThan(heartBox.x + heartBox.width);
    expect(Math.abs(shareBox.x + shareBox.width - (mainBox.x + mainBox.width))).toBeLessThan(2);
    expect(Math.abs(shareBox.y - heartBox.y)).toBeLessThan(2);
  }
  await quick.scrollIntoViewIfNeeded();
  await shot(page, "07-aksi-detail-mobile", false);

  await share.click();
  await expect(page.getByText("Tautan produk disalin.")).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toBe(new URL(`/products/${slug}`, page.url()).toString());

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.reload();
  await page.getByRole("link", { name: "Beli sekarang" }).scrollIntoViewIfNeeded();
  await shot(page, "08-aksi-detail-desktop", false);
  await context.close();
});

test("info penjual di detail produk: nama, ulasan, kota", async ({ page }) => {
  const product = await activeWithStrike(page);
  const profile = await seller(page, product.seller.username);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/products/${product.slug}`);
  const info = page.locator("[data-seller-info]");
  const lines = info.locator(":scope > p");
  await expect(lines).toHaveCount(profile.city ? 3 : 2);
  await expect(lines.nth(0)).toHaveText(profile.name);
  await expect(lines.nth(1)).toHaveText(/Belum ada ulasan|dari 5/);
  if (profile.city) await expect(lines.nth(2)).toHaveText(profile.city);
  await expect(info.getByText(/pengikut|Bergabung/)).toHaveCount(0);
  const section = page.locator("section[aria-labelledby='seller-title']");
  await expect(section.getByRole("link", { name: "Lihat toko" })).toBeVisible();
  await section.scrollIntoViewIfNeeded();
  await section.screenshot({ path: join(shotDir, "03-info-penjual.png") });
});

test("halaman toko: pengikut dan kota, tombol sejajar, toolbar sebaris", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await loginViaApi(context, demo.buyerEmail, demo.password);
  const page = await context.newPage();
  const product = await activeWithStrike(page);
  const profile = await seller(page, product.seller.username);
  expect(profile.city).not.toBeNull();
  await page.goto(`/sellers/${profile.username}`);

  const meta = page.locator("[data-seller-meta]");
  await expect(meta).toHaveText(`${profile.follower_count} pengikut · ${profile.city}`);

  const follow = page.getByRole("button", { name: /^(Ikuti|Berhenti mengikuti)$/ });
  const block = page.getByRole("button", { name: /blokir/i });
  const report = page.getByRole("button", { name: /Laporkan/ });
  const followY = await centerY(follow);
  expect(Math.abs((await centerY(block)) - followY)).toBeLessThan(2);
  expect(Math.abs((await centerY(report)) - followY)).toBeLessThan(2);

  const toolbar = page.locator("[data-listing-toolbar]");
  const heading = toolbar.getByRole("heading", { level: 2 });
  await expect(heading).toHaveText(`Listing aktif (${profile.active_listing_count})`);
  const sort = toolbar.getByRole("combobox", { name: "Urutkan" });
  await expect(sort).toBeVisible();
  expect(Math.abs((await centerY(sort)) - (await centerY(heading)))).toBeLessThan(4);
  await expect(toolbar.getByText(/\d+ produk/)).toHaveCount(0);
  await expect(toolbar.getByText("Urutkan", { exact: true })).toHaveClass("sr-only");
  await shot(page, "04-toko-desktop", false);

  const wasFollowing = (await follow.getAttribute("aria-pressed")) === "true";
  await follow.click();
  const nextCount = profile.follower_count + (wasFollowing ? -1 : 1);
  await expect(meta).toHaveText(`${nextCount} pengikut · ${profile.city}`);
  await follow.click();
  await expect(meta).toHaveText(`${profile.follower_count} pengikut · ${profile.city}`);

  await page.setViewportSize({ width: 360, height: 780 });
  await page.reload();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  expect(Math.abs((await centerY(sort)) - (await centerY(heading)))).toBeLessThan(4);
  await shot(page, "05-toko-mobile", false);
  await context.close();
});

test("favicon dan manifest memakai ikon Preloved", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("link[rel='icon'][href='/icons/icon.svg']")).toHaveCount(1);
  await expect(page.locator("link[rel='apple-touch-icon']")).toHaveAttribute(
    "href",
    "/icons/apple-touch-icon.png",
  );
  await expect(page.locator("meta[name='theme-color']")).toHaveAttribute("content", "#00683d");
  const manifestHref = await page.locator("link[rel='manifest']").getAttribute("href");
  expect(manifestHref).toBeTruthy();
  const manifest = (await (await page.request.get(manifestHref ?? "")).json()) as {
    theme_color: string;
    icons: Array<{ src: string; purpose?: string }>;
  };
  expect(manifest.theme_color).toBe("#00683d");
  expect(manifest.icons.map((icon) => icon.src)).toEqual(
    expect.arrayContaining([
      "/icons/icon.svg",
      "/icons/icon-192.png",
      "/icons/icon-512.png",
      "/icons/maskable-512.png",
    ]),
  );
  for (const icon of manifest.icons) {
    const response = await page.request.get(icon.src);
    expect(response.ok()).toBeTruthy();
  }
  await page.goto("/icons/icon-512.png");
  await shot(page, "06-ikon-512", false);
});
