/**
 * Per-route latency from the backend's JSON request logs (ARCHITECTURE.md §8:
 * measure first). Each "request completed" line carries `route` (the
 * template) and `responseTime` (ms).
 *
 *   ts-node scripts/perf/latency-report.ts backend.log
 *   docker compose logs backend --no-log-prefix --since 24h | \
 *     ts-node scripts/perf/latency-report.ts
 *
 * Prints count, p50, p95, p99 and max per `METHOD /route`, slowest p95 first.
 */
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

import { summarizeLatency } from '../../src/common/metrics/latency-report';

async function main() {
  const file = process.argv[2];
  const input = file ? createReadStream(file) : process.stdin;
  const lines: string[] = [];
  for await (const line of createInterface({ input, crlfDelay: Infinity })) lines.push(line);
  const rows = summarizeLatency(lines);
  if (rows.length === 0) {
    console.error(
      'No request logs with a route found (is LOG_LEVEL at least info, and the output JSON?)',
    );
    process.exit(1);
  }
  const pad = (s: string | number, n: number) => String(s).padStart(n);
  const row = (cells: Array<string | number>) =>
    `${String(cells[0]).slice(0, 48).padEnd(48)} ${pad(cells[1], 7)} ${pad(cells[2], 6)} ${pad(cells[3], 6)} ${pad(cells[4], 6)} ${pad(cells[5], 7)}\n`;
  // stdout, so the table can be piped or saved.
  process.stdout.write(row(['route', 'count', 'p50', 'p95', 'p99', 'max']));
  for (const r of rows) process.stdout.write(row([r.route, r.count, r.p50, r.p95, r.p99, r.max]));
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
