import type { Browser } from "@playwright/test";

export async function pngFixture(
  browser: Browser,
  label: string,
  hue: number,
  size: { width: number; height: number } = { width: 600, height: 800 },
): Promise<Buffer> {
  const page = await browser.newPage();
  const base64 = await page.evaluate(
    ({ text, color, width, height }) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("canvas tidak tersedia");
      context.fillStyle = `hsl(${color}, 55%, 55%)`;
      context.fillRect(0, 0, width, height);
      context.fillStyle = "#ffffff";
      context.font = "bold 48px sans-serif";
      context.fillText(text, 40, Math.round(height / 2));
      return canvas.toDataURL("image/png").split(",")[1] ?? "";
    },
    { text: label, color: hue, width: size.width, height: size.height },
  );
  await page.close();
  return Buffer.from(base64, "base64");
}

export function uniqueSuffix(): string {
  return `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
}

export function uniquePhone(): string {
  return `0812${String(Math.floor(Math.random() * 100_000_000)).padStart(8, "0")}`;
}
