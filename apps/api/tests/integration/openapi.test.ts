import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { registerUser, TestClient } from "../helpers/client";
import { getHarness, type Harness } from "../helpers/harness";

let harness: Harness;

beforeAll(async () => {
  harness = await getHarness();
});

describe("openapi", () => {
  test("serves an OpenAPI 3.1 document with the main paths", async () => {
    const response = await new TestClient(harness).get<{
      openapi: string;
      paths: Record<string, unknown>;
      components: { schemas: Record<string, unknown> };
    }>("/api/v1/openapi.json");
    expect(response.status).toBe(200);
    expect(response.body.openapi).toStartWith("3.1");
    for (const path of [
      "/api/v1/auth/login",
      "/api/v1/users/me",
      "/api/v1/categories",
      "/api/v1/admin/settings",
    ]) {
      expect(Object.keys(response.body.paths)).toContain(path);
    }
    expect(Object.keys(response.body.components.schemas)).toContain("CategoryNode");
  });
});

type Operation = { security?: Array<Record<string, unknown>> };
type OpenApiDocument = { paths: Record<string, Record<string, Operation>> };
type Route = { method: string; path: string; secured: boolean };

const methods = ["get", "post", "put", "patch", "delete"];

async function documentedRoutes(): Promise<Route[]> {
  const response = await new TestClient(harness).get<OpenApiDocument>("/api/v1/openapi.json");
  const routes: Route[] = [];
  for (const [path, operations] of Object.entries(response.body.paths)) {
    for (const [method, operation] of Object.entries(operations)) {
      if (!methods.includes(method)) continue;
      routes.push({ method: method.toUpperCase(), path, secured: (operation.security ?? []).length > 0 });
    }
  }
  return routes;
}

function concretePath(path: string): string {
  return path.replace(/\{[^}]+\}/g, () => crypto.randomUUID());
}

describe("route authorization", () => {
  beforeEach(async () => {
    await harness.reset();
  });

  test("every secured route rejects requests without a session", async () => {
    const routes = (await documentedRoutes()).filter((route) => route.secured);
    expect(routes.length).toBeGreaterThan(100);
    const failures: string[] = [];
    for (const route of routes) {
      const response = await new TestClient(harness).request(route.method, concretePath(route.path), {
        body: route.method === "GET" || route.method === "DELETE" ? undefined : {},
      });
      if (response.status !== 401) failures.push(`${route.method} ${route.path} -> ${response.status}`);
    }
    expect(failures).toEqual([]);
  });

  test("every admin route rejects a regular user", async () => {
    const routes = (await documentedRoutes()).filter((route) => route.path.startsWith("/api/v1/admin/"));
    expect(routes.length).toBeGreaterThan(40);
    const user = await registerUser(harness);
    const failures: string[] = [];
    for (const route of routes) {
      const response = await user.client.request(route.method, concretePath(route.path), {
        body: route.method === "GET" || route.method === "DELETE" ? undefined : {},
      });
      if (response.status !== 403 && response.status !== 404) {
        failures.push(`${route.method} ${route.path} -> ${response.status}`);
      }
    }
    expect(failures).toEqual([]);
  });

  test("every documented write route is secured unless it is on the public allowlist", async () => {
    const publicWrites = new Set([
      "POST /api/v1/auth/register",
      "POST /api/v1/auth/login",
      "POST /api/v1/auth/forgot-password",
      "POST /api/v1/auth/reset-password",
      "POST /api/v1/auth/verify-email",
      "POST /api/v1/users/me/email-change/confirm",
      "POST /api/v1/users/me/email-change/cancel",
      "POST /api/v1/webhooks/midtrans",
      "POST /api/v1/products/{id}/views",
    ]);
    const unsecured = (await documentedRoutes())
      .filter((route) => route.method !== "GET" && !route.secured)
      .map((route) => `${route.method} ${route.path}`)
      .filter((route) => !publicWrites.has(route));
    expect(unsecured).toEqual([]);
  });
});
