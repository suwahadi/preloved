import { getConnInfo } from "hono/bun";
import { createMiddleware } from "hono/factory";
import { getEnv } from "../config/env";
import { logger } from "../lib/logger";
import { recordRequestMetric } from "../lib/metrics";
import { firstForwardedIp, isTrustedProxy, isValidIp } from "../lib/net";
import type { AppEnv } from "../types";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function resolveRemoteAddress(c: Parameters<typeof getConnInfo>[0]): string | undefined {
  try {
    return getConnInfo(c).remote.address;
  } catch {
    return undefined;
  }
}

export const requestContext = createMiddleware<AppEnv>(async (c, next) => {
  const started = performance.now();
  const incomingId = c.req.header("x-request-id");
  const requestId = incomingId && uuidPattern.test(incomingId) ? incomingId : Bun.randomUUIDv7();
  c.set("requestId", requestId);
  c.set("user", null);
  c.set("session", null);

  const env = getEnv();
  const remote = resolveRemoteAddress(c);
  const forwarded = firstForwardedIp(c.req.header("x-forwarded-for"));
  const trustForwarded =
    remote === undefined ? env.NODE_ENV === "test" : isTrustedProxy(remote, env.TRUSTED_PROXY_CIDRS);
  const candidate = trustForwarded && forwarded ? forwarded : (remote ?? "127.0.0.1");
  c.set("clientIp", isValidIp(candidate) ? candidate : "127.0.0.1");
  c.set("internalRequest", trustForwarded && forwarded === undefined && remote !== undefined);

  await next();

  c.header("X-Request-Id", requestId);
  const durationMs = Math.round((performance.now() - started) * 10) / 10;
  const routePath = c.req.routePath ?? c.req.path;
  recordRequestMetric(`${c.req.method} ${routePath}`, c.res.status, durationMs);
  if (!c.req.path.endsWith("/health")) {
    logger.info("request", {
      request_id: requestId,
      user_id: c.get("user")?.id ?? null,
      method: c.req.method,
      path: c.req.path,
      status: c.res.status,
      duration_ms: durationMs,
    });
  }
});
