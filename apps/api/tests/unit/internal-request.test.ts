import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { createApp } from "../../src/app";
import { resetRateLimits } from "../../src/lib/rate-limit";

const app = createApp();
const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: app.fetch });
const csrfUrl = `http://127.0.0.1:${server.port}/api/v1/auth/csrf`;

async function statuses(count: number, headers: Record<string, string>): Promise<number[]> {
  const results: number[] = [];
  for (let index = 0; index < count; index += 1) {
    const response = await fetch(csrfUrl, { headers });
    await response.arrayBuffer();
    results.push(response.status);
  }
  return results;
}

afterAll(() => {
  server.stop(true);
});

beforeEach(() => {
  resetRateLimits();
});

describe("general API rate limit", () => {
  test("skips internal calls from a trusted proxy without X-Forwarded-For", async () => {
    const results = await statuses(305, {});
    expect(results.every((status) => status === 200)).toBe(true);
  });

  test("limits forwarded client traffic per client IP", async () => {
    const results = await statuses(301, { "x-forwarded-for": "203.0.113.9" });
    expect(results.slice(0, 300).every((status) => status === 200)).toBe(true);
    expect(results[300]).toBe(429);
  });
});
