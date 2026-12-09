import { tooManyRequests } from "./errors";
import { now } from "./time/clock";

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();
let lastSweep = 0;

function sweep(current: number): void {
  if (current - lastSweep < 60_000) return;
  lastSweep = current;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= current) buckets.delete(key);
  }
}

export type RateLimitResult = { allowed: boolean; remaining: number; retryAfterSeconds: number };

export function hitRateLimit(name: string, key: string, limit: number, windowMs: number): RateLimitResult {
  const current = now().getTime();
  sweep(current);
  const bucketKey = `${name}:${key}`;
  let bucket = buckets.get(bucketKey);
  if (!bucket || bucket.resetAt <= current) {
    bucket = { count: 0, resetAt: current + windowMs };
    buckets.set(bucketKey, bucket);
  }
  bucket.count += 1;
  const allowed = bucket.count <= limit;
  return {
    allowed,
    remaining: Math.max(0, limit - bucket.count),
    retryAfterSeconds: Math.ceil((bucket.resetAt - current) / 1000),
  };
}

export function peekRateLimit(name: string, key: string): number {
  const bucket = buckets.get(`${name}:${key}`);
  if (!bucket || bucket.resetAt <= now().getTime()) return 0;
  return bucket.count;
}

export function enforceRateLimit(name: string, key: string, limit: number, windowMs: number): void {
  const result = hitRateLimit(name, key, limit, windowMs);
  if (!result.allowed) throw tooManyRequests(result.retryAfterSeconds);
}

export function resetRateLimits(): void {
  buckets.clear();
}

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
