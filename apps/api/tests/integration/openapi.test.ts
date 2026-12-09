import { beforeAll, describe, expect, test } from "bun:test";
import { TestClient } from "../helpers/client";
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
