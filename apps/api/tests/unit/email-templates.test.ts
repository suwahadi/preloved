import { afterEach, describe, expect, test } from "bun:test";
import { emailTemplates, renderEmail } from "../../src/lib/email/templates";
import { setClockForTesting } from "../../src/lib/time/clock";

const context = { appName: "Marketplace Preloved", appUrl: "https://preloved.example" };

afterEach(() => {
  setClockForTesting(undefined);
});

describe("renderEmail", () => {
  test("uses brand colors, a fallback link, and a centered footer", () => {
    setClockForTesting(new Date("2026-12-31T18:00:00Z"));
    const email = renderEmail(
      "verify_email",
      { name: "Putri", url: "https://preloved.example/v?t=a&b=1" },
      context,
    );
    expect(email.subject).toBe("Verifikasi email kamu");
    expect(email.html).toContain("background:#00683d");
    expect(email.html).toContain("Tombol tidak bisa diklik?");
    expect(email.html).toContain("https://preloved.example/v?t=a&amp;b=1");
    expect(email.html).toContain("text-align:center");
    expect(email.html).toContain("© 2027 Marketplace Preloved");
    expect(email.html).toContain("aktivitas penting di akun kamu");
    expect(email.text).toContain("Verifikasi Email: https://preloved.example/v?t=a&b=1");
    expect(email.text).toContain("© 2027 Marketplace Preloved");
  });

  test("adds the notification settings link only to chat and offer emails", () => {
    const chat = renderEmail(
      "chat_digest",
      { product_title: "Jaket", count: 2, sender_name: "Citra", url: "https://preloved.example/inbox" },
      context,
    );
    expect(chat.html).toContain("https://preloved.example/account/notifications");
    expect(chat.text).toContain("Atur notifikasi: https://preloved.example/account/notifications");
    const order = renderEmail("order_paid_buyer", { order_number: "ORD-1", url: "https://x" }, context);
    expect(order.html).not.toContain("/account/notifications");
  });

  test("escapes user-provided values in every template", () => {
    for (const name of Object.keys(emailTemplates) as Array<keyof typeof emailTemplates>) {
      const email = renderEmail(
        name,
        { name: "<script>", product_title: "<b>x</b>", url: "https://x" },
        context,
      );
      expect(email.html).not.toContain("<script>");
      expect(email.html).not.toContain("<b>x</b>");
    }
  });
});
