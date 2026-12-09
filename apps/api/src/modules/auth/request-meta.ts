import type { Context } from "hono";
import { DEVICE_COOKIE, readCookie, setDeviceCookie } from "../../lib/cookies";
import type { AppEnv } from "../../types";
import type { RequestMeta } from "./service";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function ensureDeviceId(c: Context<AppEnv>): string {
  const existing = readCookie(c, DEVICE_COOKIE);
  if (existing && uuidPattern.test(existing)) return existing;
  const deviceId = crypto.randomUUID();
  setDeviceCookie(c, deviceId);
  return deviceId;
}

export function requestMeta(c: Context<AppEnv>): RequestMeta {
  return { ip: c.get("clientIp"), userAgent: c.req.header("user-agent"), deviceId: ensureDeviceId(c) };
}
