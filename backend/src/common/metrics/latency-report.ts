/** Per-route latency, from pino's "request completed" lines. */
export type LatencyRow = {
  route: string;
  count: number;
  p50: number;
  p95: number;
  p99: number;
  max: number;
};

type RequestLog = { req?: { method?: string }; route?: string; responseTime?: number };

/** Nearest-rank percentile of an ascending list. */
function percentile(sorted: number[], p: number): number {
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length, Math.max(1, rank)) - 1];
}

/**
 * Group request logs by `METHOD /route/:template` and report count, p50, p95,
 * p99 and max response time (ms), slowest p95 first. Lines that are not JSON,
 * not request logs, or have no matched route (404s) are skipped.
 */
export function summarizeLatency(lines: Iterable<string>): LatencyRow[] {
  const byRoute = new Map<string, number[]>();
  for (const line of lines) {
    let entry: RequestLog;
    try {
      entry = JSON.parse(line) as RequestLog;
    } catch {
      continue; // not a JSON log line (pretty output, a stack trace)
    }
    if (typeof entry.responseTime !== 'number' || !entry.route || !entry.req?.method) continue;
    const key = `${entry.req.method} ${entry.route}`;
    const times = byRoute.get(key) ?? [];
    times.push(entry.responseTime);
    byRoute.set(key, times);
  }
  const rows: LatencyRow[] = [];
  for (const [route, times] of byRoute) {
    const sorted = [...times].sort((a, b) => a - b);
    rows.push({
      route,
      count: sorted.length,
      p50: percentile(sorted, 50),
      p95: percentile(sorted, 95),
      p99: percentile(sorted, 99),
      max: sorted[sorted.length - 1],
    });
  }
  return rows.sort((a, b) => b.p95 - a.p95 || b.count - a.count);
}
