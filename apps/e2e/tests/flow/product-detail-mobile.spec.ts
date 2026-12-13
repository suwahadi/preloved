import { expect, test } from "@playwright/test";
import { apiCall } from "../../support/session";
import { waitForContent } from "../../support/ui";

const longValue =
  "Kota Administrasi Jakarta Selatan, Daerah Khusus Ibukota Jakarta, Formal, Streetwear, Vintage";
const longWord = "SuperPanjangTanpaSpasiSamaSekaliUntukMengujiLebarHalamanProdukDiLayarKecil";

test.use({ viewport: { width: 360, height: 760 }, isMobile: true, hasTouch: true });

test("detail produk mobile tidak melebar walau nilai fakta, judul, dan deskripsi panjang", async ({
  page,
}) => {
  const list = await apiCall<{ data: Array<{ slug: string }> }>(page.request, "GET", "/search?limit=1");
  const slug = list.data[0]?.slug;
  expect(slug).toBeTruthy();
  await page.goto(`/products/${slug}`);
  await waitForContent(page);

  const result = await page.evaluate(
    ({ value, word }) => {
      const facts = document.querySelectorAll("[data-product-facts] dd span");
      for (const span of facts) span.textContent = value;
      const title = document.querySelector("main h1");
      if (title) title.textContent = `Blazer ${word}`;
      const description = document.querySelector("section[aria-labelledby='details-title'] p");
      if (description) description.textContent = `Detail ${word}${word}`;
      const sellerName = document.querySelector("[data-seller-info] p");
      if (sellerName) sellerName.textContent = word;
      return {
        facts: facts.length,
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      };
    },
    { value: longValue, word: longWord },
  );

  expect(result.facts).toBeGreaterThan(3);
  expect(result.overflow).toBeLessThanOrEqual(0);
  const facts = page.locator("[data-product-facts]");
  const box = await facts.boundingBox();
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(360);
});
