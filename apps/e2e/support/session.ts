import { type APIRequestContext, type BrowserContext, expect } from "@playwright/test";
import { urls } from "./config";

export type ApiEnvelope<T> = { data: T };

async function csrfToken(request: APIRequestContext): Promise<string> {
  const response = await request.get(`${urls.api}/api/v1/auth/csrf`);
  expect(response.ok()).toBeTruthy();
  const body = (await response.json()) as ApiEnvelope<{ csrf_token: string }>;
  return body.data.csrf_token;
}

export async function apiCall<T>(
  request: APIRequestContext,
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = { origin: urls.web };
  if (method !== "GET") headers["x-csrf-token"] = await csrfToken(request);
  const response = await request.fetch(`${urls.api}/api/v1${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { data: body }),
  });
  const text = await response.text();
  if (!response.ok()) throw new Error(`${method} ${path} -> ${response.status()}: ${text}`);
  return (text.length > 0 ? JSON.parse(text) : {}) as T;
}

export async function loginViaApi(context: BrowserContext, email: string, password: string): Promise<void> {
  await apiCall(context.request, "POST", "/auth/login", { email, password });
}
