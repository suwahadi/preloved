import type { Harness } from "./harness";

export const TEST_ORIGIN = "http://localhost:3000";

type RequestOptions = {
  body?: unknown;
  form?: FormData;
  headers?: Record<string, string>;
  ip?: string;
  withCsrf?: boolean;
  origin?: string | null;
};

export type TestResponse<T = unknown> = { status: number; body: T; headers: Headers; raw: Response };

export class TestClient {
  readonly cookies = new Map<string, string>();
  ip: string;

  constructor(
    private readonly harness: Harness,
    ip = "10.0.0.1",
  ) {
    this.ip = ip;
  }

  private cookieHeader(): string {
    return [...this.cookies.entries()].map(([name, value]) => `${name}=${value}`).join("; ");
  }

  private storeCookies(response: Response): void {
    for (const header of response.headers.getSetCookie()) {
      const [pair] = header.split(";");
      if (!pair) continue;
      const separator = pair.indexOf("=");
      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1).trim();
      if (value === "" || /max-age=0/i.test(header)) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }

  async ensureCsrf(): Promise<string> {
    const existing = this.cookies.get("csrf_token");
    if (existing) return existing;
    await this.request("GET", "/api/v1/auth/csrf");
    return this.cookies.get("csrf_token") as string;
  }

  async request<T = unknown>(
    method: string,
    path: string,
    options: RequestOptions = {},
  ): Promise<TestResponse<T>> {
    const headers: Record<string, string> = {
      "x-forwarded-for": options.ip ?? this.ip,
      ...(options.headers ?? {}),
    };
    const unsafe = !["GET", "HEAD", "OPTIONS"].includes(method);
    if (unsafe && options.withCsrf !== false) {
      headers["x-csrf-token"] = await this.ensureCsrf();
    }
    if (unsafe && options.origin !== null) headers.origin = options.origin ?? TEST_ORIGIN;
    const cookie = this.cookieHeader();
    if (cookie) headers.cookie = cookie;
    let body: RequestInit["body"];
    if (options.form) {
      body = options.form;
    } else if (options.body !== undefined) {
      body = JSON.stringify(options.body);
      headers["content-type"] = "application/json";
    }
    const response = await this.harness.app.request(path, { method, headers, body });
    this.storeCookies(response);
    const text = await response.clone().text();
    let parsed: unknown = text;
    if ((response.headers.get("content-type") ?? "").includes("application/json") && text.length > 0) {
      parsed = JSON.parse(text);
    }
    return { status: response.status, body: parsed as T, headers: response.headers, raw: response };
  }

  get<T = unknown>(path: string, options?: RequestOptions) {
    return this.request<T>("GET", path, options);
  }
  post<T = unknown>(path: string, body?: unknown, options: RequestOptions = {}) {
    return this.request<T>("POST", path, { ...options, body });
  }
  put<T = unknown>(path: string, body?: unknown, options: RequestOptions = {}) {
    return this.request<T>("PUT", path, { ...options, body });
  }
  patch<T = unknown>(path: string, body?: unknown, options: RequestOptions = {}) {
    return this.request<T>("PATCH", path, { ...options, body });
  }
  delete<T = unknown>(path: string, options: RequestOptions = {}) {
    return this.request<T>("DELETE", path, options);
  }
}

export type DataBody<T> = { data: T };
export type ErrorBody = {
  error: { code: string; message: string; details?: Array<{ field: string; message: string }> };
};

let userCounter = 0;

export function uniqueEmail(prefix = "user"): string {
  userCounter += 1;
  return `${prefix}${userCounter}-${Date.now()}@example.com`;
}

export async function registerUser(
  harness: Harness,
  options: { email?: string; password?: string; name?: string; verify?: boolean; ip?: string } = {},
): Promise<{ client: TestClient; email: string; password: string; userId: string }> {
  const client = new TestClient(
    harness,
    options.ip ?? `10.1.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`,
  );
  const email = options.email ?? uniqueEmail();
  const password = options.password ?? "Sangat-Rahasia-2026";
  const response = await client.post<DataBody<{ user: { id: string } }>>("/api/v1/auth/register", {
    email,
    password,
    name: options.name ?? "Pengguna Uji",
    accept_terms: true,
    age_confirmed: true,
    turnstile_token: "turnstile-ok",
  });
  if (response.status !== 201) {
    throw new Error(`register failed: ${response.status} ${JSON.stringify(response.body)}`);
  }
  const userId = response.body.data.user.id;
  if (options.verify !== false) {
    await harness.sql`update users set email_verified_at = now() where id = ${userId}`;
  }
  return { client, email, password, userId };
}

export async function makeAdmin(harness: Harness, userId: string): Promise<void> {
  await harness.sql`update users set role = 'admin' where id = ${userId}`;
}

export function extractTokenFromEmail(text: string, path: string): string {
  const match = new RegExp(`${path.replace(/[/]/g, "\\/")}\\?token=([^\\s&]+)`).exec(text);
  if (!match?.[1]) throw new Error(`token for ${path} not found in email`);
  return decodeURIComponent(match[1]);
}
