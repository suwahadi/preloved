type RouteMetric = { count: number; errors: number; durations: number[] };

const routeMetrics = new Map<string, RouteMetric>();
const MAX_SAMPLES = 500;
let startedAt = Date.now();

export function recordRequestMetric(route: string, status: number, durationMs: number): void {
  let metric = routeMetrics.get(route);
  if (!metric) {
    metric = { count: 0, errors: 0, durations: [] };
    routeMetrics.set(route, metric);
  }
  metric.count += 1;
  if (status >= 500) metric.errors += 1;
  metric.durations.push(durationMs);
  if (metric.durations.length > MAX_SAMPLES) metric.durations.shift();
}

function percentile(values: number[], fraction: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((left, right) => left - right);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(fraction * sorted.length) - 1));
  return sorted[index] ?? 0;
}

export function snapshotMetrics() {
  let totalCount = 0;
  let totalErrors = 0;
  const routes = [...routeMetrics.entries()].map(([route, metric]) => {
    totalCount += metric.count;
    totalErrors += metric.errors;
    return {
      route,
      count: metric.count,
      error_rate: metric.count === 0 ? 0 : metric.errors / metric.count,
      p50_ms: percentile(metric.durations, 0.5),
      p95_ms: percentile(metric.durations, 0.95),
    };
  });
  routes.sort((left, right) => right.count - left.count);
  return {
    uptime_seconds: Math.round((Date.now() - startedAt) / 1000),
    request_count: totalCount,
    error_rate: totalCount === 0 ? 0 : totalErrors / totalCount,
    routes: routes.slice(0, 100),
  };
}

export function resetMetrics(): void {
  routeMetrics.clear();
  startedAt = Date.now();
}
