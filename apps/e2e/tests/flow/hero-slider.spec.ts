import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { type Browser, type BrowserContext, expect, type Locator, type Page, test } from "@playwright/test";
import { admin, urls } from "../../support/config";
import { pngFixture } from "../../support/fixtures";
import { type ApiEnvelope, apiCall, loginViaApi } from "../../support/session";
import { confirmDialog, expectToast, waitForContent } from "../../support/ui";

const shotDir = join(import.meta.dirname, "../../screenshots/hero-slider");
const phone = { width: 390, height: 844 };
const headingPrefix = "E2E Hero";
const first = `${headingPrefix} Batik pilihan`;
const second = `${headingPrefix} Jaket musim hujan`;

async function shot(page: Page, name: string): Promise<void> {
  mkdirSync(shotDir, { recursive: true });
  await page.screenshot({ path: join(shotDir, `${name}.png`) });
}

function activeSlide(slider: Locator): Locator {
  return slider.locator("[data-hero-track] > fieldset:not([aria-hidden])");
}

async function expectActive(slider: Locator, label: string, heading: string): Promise<void> {
  await expect(activeSlide(slider)).toHaveAttribute("aria-label", label);
  await expect(activeSlide(slider).getByRole("heading", { level: 2 })).toHaveText(heading);
  const index = Number(label.split(" ")[0]);
  await expect(slider.getByRole("button", { name: `Ke slide ${index}` })).toHaveAttribute(
    "aria-current",
    "true",
  );
}

async function deleteSlideInAdmin(page: Page, heading: string): Promise<void> {
  const item = page.getByRole("listitem").filter({ has: page.getByText(heading, { exact: true }) });
  await item.getByRole("button", { name: "Ubah" }).click();
  await item.getByRole("button", { name: "Hapus" }).click();
  await confirmDialog(page, "Hapus");
  await expectToast(page, "Slide dihapus.");
  await expect(page.getByText(heading, { exact: true })).toHaveCount(0);
}

async function removeTestSlides(context: BrowserContext): Promise<void> {
  const list = await apiCall<ApiEnvelope<Array<{ heading: string }>>>(
    context.request,
    "GET",
    "/admin/hero-slides",
  );
  const headings = list.data
    .map((item) => item.heading)
    .filter((heading) => heading.startsWith(headingPrefix));
  if (headings.length === 0) return;
  const page = await context.newPage();
  await page.goto("/admin/hero-slides");
  await waitForContent(page);
  for (const heading of headings) await deleteSlideInAdmin(page, heading);
  await page.close();
}

async function createSlide(
  page: Page,
  browser: Browser,
  values: { heading: string; body?: string; label?: string; href?: string; hue: number },
): Promise<Locator> {
  await page.getByRole("button", { name: "Tambah slide" }).click();
  await page.getByLabel("Judul").fill(values.heading);
  if (values.body) await page.getByLabel("Teks (opsional)").fill(values.body);
  if (values.label) await page.getByLabel("Label tombol (opsional)").fill(values.label);
  if (values.href) await page.getByLabel("Link tombol (opsional)").fill(values.href);
  await page.getByRole("button", { name: "Simpan" }).click();
  await expectToast(page, "Slide dibuat. Unggah gambarnya agar tampil di halaman depan.");
  const item = page.getByRole("listitem").filter({ has: page.getByText(values.heading, { exact: true }) });
  const field = item.getByRole("group", { name: "Gambar slide" });
  await expect(field).toBeVisible();
  await field.locator("input[type=file]").setInputFiles({
    name: "hero.png",
    mimeType: "image/png",
    buffer: await pngFixture(browser, values.heading, values.hue, { width: 1600, height: 700 }),
  });
  await expectToast(page, "Gambar slide disimpan.");
  await expect(field.getByRole("img", { name: `Gambar slide ${values.heading}` })).toHaveAttribute(
    "src",
    /\/hero\/.+\/medium\.webp$/,
  );
  return item;
}

test.describe
  .serial("hero slider", () => {
    let adminContext: BrowserContext;

    test.beforeAll(async ({ browser }) => {
      adminContext = await browser.newContext({
        baseURL: urls.web,
        viewport: { width: 1280, height: 800 },
        locale: "id-ID",
        timezoneId: "Asia/Jakarta",
      });
      await loginViaApi(adminContext, admin.email, admin.password);
      await removeTestSlides(adminContext);
    });

    test.afterAll(async () => {
      await removeTestSlides(adminContext);
      await adminContext.close();
    });

    test("admin membuat slide, halaman depan tampil slider dengan next, prev, titik, dan autoplay", async ({
      browser,
    }) => {
      const page = await adminContext.newPage();
      await page.goto("/admin/hero-slides");
      await waitForContent(page);

      await page.getByRole("button", { name: "Tambah slide" }).click();
      await page.getByLabel("Judul").fill(first);
      await page.getByLabel("Label tombol (opsional)").fill("Lihat batik");
      await page.getByLabel("Link tombol (opsional)").fill("https://contoh.example/batik");
      await page.getByRole("button", { name: "Simpan" }).click();
      await expect(page.getByText(/^Link harus path di situs ini/)).toBeVisible();
      await page.getByRole("button", { name: "Batal" }).click();

      const firstItem = await createSlide(page, browser, {
        heading: first,
        body: "Koleksi batik bekas berkualitas dari penjual terverifikasi.",
        label: "Lihat batik",
        href: "/search?q=batik",
        hue: 165,
      });
      const field = firstItem.getByRole("group", { name: "Gambar slide" });
      await field.locator("input[type=file]").setInputFiles({
        name: "potret.png",
        mimeType: "image/png",
        buffer: await pngFixture(browser, "Potret", 20, { width: 900, height: 1200 }),
      });
      await expectToast(page, "Gambar hero harus landscape dengan lebar minimal 1200 px.");
      await firstItem.getByRole("button", { name: "Batal" }).click();

      await createSlide(page, browser, { heading: second, hue: 210 });
      await page.getByRole("button", { name: "Batal" }).click();
      const items = page.locator("[data-hero-slide-item]");
      await expect(items).toHaveCount(2);
      await expect(items.nth(0)).toContainText(first);
      await expect(items.nth(0)).toContainText("Urutan 0");
      await expect(items.nth(1)).toContainText("Urutan 1");
      await shot(page, "admin-hero-slides");

      await page.goto("/");
      await waitForContent(page);
      const slider = page.locator("[data-hero-slider]");
      await expect(slider).toBeVisible();
      await expect(slider.getByRole("button", { name: /^Ke slide/ })).toHaveCount(2);
      await expectActive(slider, "1 dari 2", first);
      const image = activeSlide(slider).locator("img");
      await expect(image).toHaveAttribute("src", /\/hero\/.+\/large\.webp$/);
      await expect
        .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
        .toBeGreaterThan(0);
      const box = await slider.boundingBox();
      expect(box?.x).toBe(0);
      expect(box?.width).toBe(await page.evaluate(() => document.documentElement.clientWidth));
      await expect(activeSlide(slider).getByRole("link", { name: "Lihat batik" })).toHaveAttribute(
        "href",
        "/search?q=batik",
      );
      await shot(page, "home-desktop");

      await page.mouse.move(640, 760);
      await expectActive(slider, "2 dari 2", second);

      await expect(slider.getByRole("button", { name: /otomatis/ })).toHaveCount(0);
      await expect(slider.getByRole("button")).toHaveCount(4);
      await page.mouse.move(640, 300);
      await slider.getByRole("button", { name: "Slide berikutnya" }).click();
      await expectActive(slider, "1 dari 2", first);
      await expect(slider.locator("[data-hero-track] > fieldset").nth(1)).not.toHaveAttribute("aria-hidden");
      await slider.getByRole("button", { name: "Slide sebelumnya" }).click();
      await expectActive(slider, "2 dari 2", second);
      await expect(slider.locator("[data-hero-track] > fieldset").nth(2)).not.toHaveAttribute("aria-hidden");
      await slider.getByRole("button", { name: "Ke slide 1" }).click();
      await expectActive(slider, "1 dari 2", first);
      await slider.getByRole("button", { name: "Slide berikutnya" }).focus();
      await page.keyboard.press("ArrowRight");
      await expectActive(slider, "2 dari 2", second);
      await page.keyboard.press("ArrowLeft");
      await expectActive(slider, "1 dari 2", first);

      await activeSlide(slider).getByRole("link", { name: "Lihat batik" }).click();
      await expect(page).toHaveURL(/\/search\?q=batik$/);
      await page.close();
    });

    test.describe("mobile", () => {
      test.use({ viewport: phone, hasTouch: true, isMobile: true, reducedMotion: "reduce" });

      test("slider mobile: konten di tengah rata kiri, geser dengan sentuhan, tanpa overflow", async ({
        page,
      }) => {
        await page.goto("/");
        await waitForContent(page);
        const slider = page.locator("[data-hero-slider]");
        await expect(slider).toBeVisible();
        await expectActive(slider, "1 dari 2", first);
        const slide = activeSlide(slider);
        const layout = await slide.evaluate((element) => {
          const frame = element.getBoundingClientRect();
          const heading = element.querySelector("h2");
          const content = heading?.parentElement?.getBoundingClientRect();
          const lefts = Array.from(element.querySelectorAll("h2, p, a")).map(
            (item) => item.getBoundingClientRect().left - frame.left,
          );
          return {
            offset: content ? content.top + content.height / 2 - (frame.top + frame.height / 2) : null,
            lefts,
          };
        });
        expect(layout.offset).not.toBeNull();
        expect(Math.abs(layout.offset ?? 99)).toBeLessThanOrEqual(2);
        expect(layout.lefts).toHaveLength(3);
        for (const left of layout.lefts) expect(left).toBe(16);
        expect(
          await slider.evaluate((element) => element.scrollWidth - element.clientWidth),
        ).toBeLessThanOrEqual(0);
        const box = await slider.boundingBox();
        expect(box?.width).toBe(phone.width);
        const heading = await activeSlide(slider).getByRole("heading", { level: 2 }).boundingBox();
        const next = await slider.getByRole("button", { name: "Slide berikutnya" }).boundingBox();
        expect(heading && next && box).toBeTruthy();
        if (heading && next && box) {
          expect(heading.y + heading.height).toBeLessThan(next.y);
          expect(next.x + next.width).toBeLessThanOrEqual(phone.width);
          expect(next.y + next.height).toBeLessThanOrEqual(box.y + box.height);
        }
        await shot(page, "home-mobile");

        const cdp = await page.context().newCDPSession(page);
        const y = Math.round((box?.y ?? 0) + 120);
        async function swipe(from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> {
          await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [from] });
          for (let index = 1; index <= 10; index += 1) {
            await cdp.send("Input.dispatchTouchEvent", {
              type: "touchMove",
              touchPoints: [
                {
                  x: Math.round(from.x + ((to.x - from.x) * index) / 10),
                  y: Math.round(from.y + ((to.y - from.y) * index) / 10),
                },
              ],
            });
          }
          await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        }

        await swipe({ x: 320, y }, { x: 60, y });
        await expectActive(slider, "2 dari 2", second);
        await swipe({ x: 60, y }, { x: 320, y });
        await expectActive(slider, "1 dari 2", first);
        await swipe({ x: 60, y }, { x: 320, y });
        await expectActive(slider, "2 dari 2", second);
        await swipe({ x: 200, y }, { x: 215, y });
        await expectActive(slider, "2 dari 2", second);
        await swipe({ x: 200, y: y + 40 }, { x: 210, y: y - 60 });
        await expectActive(slider, "2 dari 2", second);
      });
    });

    test("admin menghapus slide, halaman depan kembali tanpa slider", async () => {
      const page = await adminContext.newPage();
      await page.goto("/admin/hero-slides");
      await waitForContent(page);
      for (const heading of [first, second]) await deleteSlideInAdmin(page, heading);
      await expect(page.getByText("Belum ada slide. Halaman depan memakai judul bawaan.")).toBeVisible();
      await page.goto("/");
      await waitForContent(page);
      await expect(page.locator("[data-hero-slider]")).toHaveCount(0);
      await page.close();
    });
  });
