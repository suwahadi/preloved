import { describe, expect, test } from "bun:test";
import type { ErrorEvent } from "@sentry/nextjs";
import { redactText, scrubEvent, sentryOptions, stripQuery } from "@/lib/sentry/scrub";

describe("sentry scrubbing", () => {
  test("redacts emails and Indonesian phone numbers", () => {
    expect(redactText("Gagal kirim ke ayu@example.com, HP 0812-3456-7890")).toBe(
      "Gagal kirim ke [email], HP [phone]",
    );
    expect(redactText("+6281234567890 dan 6285712345678")).toBe("[phone] dan [phone]");
    expect(redactText("Order PL-20261209-0001 total 150000")).toBe("Order PL-20261209-0001 total 150000");
  });

  test("strips query strings and fragments", () => {
    expect(stripQuery("https://www.example.com/reset-password?token=secret#x")).toBe(
      "https://www.example.com/reset-password",
    );
    expect(stripQuery("/products/abc")).toBe("/products/abc");
  });

  test("removes cookies, sensitive headers, bodies and user details", () => {
    const event: ErrorEvent = {
      type: undefined,
      message: "Login gagal untuk budi@example.com",
      request: {
        url: "https://www.example.com/verify-email?token=abc",
        method: "POST",
        data: { password: "rahasia" },
        query_string: "token=abc",
        cookies: { sid: "session" },
        headers: {
          Cookie: "sid=session",
          Authorization: "Bearer x",
          "x-csrf-token": "csrf",
          "User-Agent": "Mozilla",
          Referer: "https://www.example.com/login?next=/account",
        },
      },
      user: { id: "user-1", email: "budi@example.com", ip_address: "1.2.3.4" },
      exception: { values: [{ type: "Error", value: "Email budi@example.com sudah dipakai" }] },
      breadcrumbs: [
        {
          category: "fetch",
          data: { url: "https://api.example.com/api/v1/auth/reset?token=abc", body: "secret" },
        },
      ],
    };
    const scrubbed = scrubEvent(event);
    expect(scrubbed.message).toBe("Login gagal untuk [email]");
    expect(scrubbed.request).toEqual({
      method: "POST",
      url: "https://www.example.com/verify-email",
      headers: { "User-Agent": "Mozilla", Referer: "https://www.example.com/login" },
    });
    expect(scrubbed.user).toEqual({ id: "user-1" });
    expect(scrubbed.exception?.values?.[0]?.value).toBe("Email [email] sudah dipakai");
    expect(scrubbed.breadcrumbs?.[0]?.data).toEqual({ url: "https://api.example.com/api/v1/auth/reset" });
  });

  test("disables automatic data collection and tracing", () => {
    const options = sentryOptions({
      dsn: "https://key@o1.ingest.sentry.io/1",
      environment: "staging",
      release: "abc",
    });
    expect(options.dataCollection).toEqual({
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    });
    expect(options.tracesSampleRate).toBe(0);
    expect(options.release).toBe("abc");
  });
});
