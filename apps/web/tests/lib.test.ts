import { describe, expect, test } from "bun:test";
import { describeUserAgent } from "../components/account/sessions-list";
import { parseMarkdown, safeHref } from "../lib/markdown";
import { activeNavKey, safeNextPath } from "../lib/navigation";
import { buildCsp, securityHeaders } from "../lib/security/csp";
import { disallowedPaths } from "../lib/seo";

describe("buildCsp", () => {
  const base = {
    nonce: "abc123",
    isDev: false,
    apiUrl: "https://api.example.com",
    mediaBaseUrl: "https://cdn.example.com/public-media",
    analyticsOrigin: "https://analytics.example.com",
    sentryDsn: "https://key@o1.ingest.sentry.io/42",
  };

  test("includes nonce, payment, captcha, media, and API origins", () => {
    const csp = buildCsp(base);
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("'nonce-abc123'");
    expect(csp).toContain("https://app.midtrans.com");
    expect(csp).toContain("https://app.sandbox.midtrans.com");
    expect(csp).toContain(
      "frame-src https://app.midtrans.com https://app.sandbox.midtrans.com https://challenges.cloudflare.com",
    );
    expect(csp).toContain("img-src 'self' data: blob: https://cdn.example.com https://api.example.com");
    expect(csp).toContain(
      "connect-src 'self' https://api.example.com https://analytics.example.com https://o1.ingest.sentry.io https://app.midtrans.com https://app.sandbox.midtrans.com",
    );
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toContain("unsafe-eval");
  });

  test("allows eval only in development and skips empty origins", () => {
    const csp = buildCsp({ ...base, isDev: true, analyticsOrigin: "", sentryDsn: "" });
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).not.toContain("analytics.example.com");
    expect(csp).not.toContain("upgrade-insecure-requests");
  });

  test("adds HSTS only for production-like environments", () => {
    expect(securityHeaders(true)["Strict-Transport-Security"]).toBe("max-age=31536000; includeSubDomains");
    expect(securityHeaders(false)["Strict-Transport-Security"]).toBeUndefined();
    expect(securityHeaders(false)["X-Frame-Options"]).toBe("DENY");
  });
});

describe("safeNextPath", () => {
  test("accepts only same-site relative paths", () => {
    expect(safeNextPath("/account/security")).toBe("/account/security");
    expect(safeNextPath("//evil.example")).toBe("/");
    expect(safeNextPath("https://evil.example")).toBe("/");
    expect(safeNextPath("/\\evil")).toBe("/");
    expect(safeNextPath(null, "/login")).toBe("/login");
  });
});

describe("markdown", () => {
  test("parses headings, paragraphs, and lists", () => {
    const blocks = parseMarkdown(
      "# Judul\n\nParagraf satu\nlanjut.\n\n- satu\n- dua\n\n1. pertama\n2. kedua",
    );
    expect(blocks).toEqual([
      { type: "heading", level: 1, text: "Judul" },
      { type: "paragraph", text: "Paragraf satu lanjut." },
      { type: "list", ordered: false, items: ["satu", "dua"] },
      { type: "list", ordered: true, items: ["pertama", "kedua"] },
    ]);
  });

  test("blocks unsafe link protocols", () => {
    expect(safeHref("javascript:alert(1)")).toBeNull();
    expect(safeHref("data:text/html,x")).toBeNull();
    expect(safeHref("//evil.example")).toBeNull();
    expect(safeHref("/terms")).toBe("/terms");
    expect(safeHref("https://example.com/a")).toBe("https://example.com/a");
  });
});

describe("session labels", () => {
  test("describes common user agents", () => {
    expect(
      describeUserAgent(
        "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36",
      ),
    ).toBe("Chrome · Android");
    expect(describeUserAgent(null)).toBe("Perangkat tidak dikenal");
  });
});

describe("robots", () => {
  test("disallows private and auth areas", () => {
    for (const path of ["/account", "/admin", "/search", "/login", "/checkout"]) {
      expect(disallowedPaths).toContain(path);
    }
  });
});

describe("activeNavKey", () => {
  const matchers = [
    { key: "home", prefixes: ["/"] },
    { key: "sell", prefixes: ["/dashboard/products/new"] },
    { key: "account", prefixes: ["/account", "/dashboard"] },
  ] as const;

  test("matches the root path only exactly", () => {
    expect(activeNavKey("/", matchers)).toBe("home");
    expect(activeNavKey("/products/abc", matchers)).toBeNull();
  });

  test("prefers the longest matching prefix on segment boundaries", () => {
    expect(activeNavKey("/dashboard/products/new", matchers)).toBe("sell");
    expect(activeNavKey("/dashboard/products/123/edit", matchers)).toBe("account");
    expect(activeNavKey("/accounting", matchers)).toBeNull();
    expect(activeNavKey(null, matchers)).toBeNull();
  });
});
