import { expect } from "@playwright/test";
import { urls } from "./config";
import type { CapturedEmail } from "./mock-server";

export async function emailsFor(address: string): Promise<CapturedEmail[]> {
  const response = await fetch(`${urls.mocks}/e2e/emails?to=${encodeURIComponent(address)}`);
  return (await response.json()) as CapturedEmail[];
}

export async function waitForLink(address: string, pathPrefix: string): Promise<string> {
  let link: string | undefined;
  const pattern = new RegExp(`${urls.web.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}${pathPrefix}[^\\s"'<>)]*`);
  await expect
    .poll(
      async () => {
        for (const email of (await emailsFor(address)).reverse()) {
          const match = pattern.exec(email.text) ?? pattern.exec(email.html);
          if (match) {
            link = match[0].replace(/&amp;/g, "&");
            return true;
          }
        }
        return false;
      },
      { timeout: 30_000, message: `email ${pathPrefix} untuk ${address}` },
    )
    .toBe(true);
  if (!link) throw new Error("link tidak ditemukan");
  return link;
}

export async function settlePayment(orderNumber: string): Promise<void> {
  const response = await fetch(`${urls.mocks}/e2e/midtrans/settle/${encodeURIComponent(orderNumber)}`, {
    method: "POST",
  });
  const body = (await response.json()) as { webhook_status?: number };
  expect(body.webhook_status).toBe(200);
}
