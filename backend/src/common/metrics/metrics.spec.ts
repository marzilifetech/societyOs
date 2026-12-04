/**
 * P0 of the performance plan (ARCHITECTURE.md §8): measure before changing
 * anything. Each request log carries its ROUTE TEMPLATE, the runtime logs
 * event-loop delay and memory every minute, and a report turns the logs into
 * per-route p50/p95/p99.
 *
 * What would make these fail: logs keyed by the raw URL (every
 * /notices/<uuid> its own "route", so nothing aggregates); nanoseconds or
 * bytes reported as milliseconds or megabytes; a histogram never reset (every
 * minute would repeat the worst minute ever); percentiles off by one rank.
 */
import { summarizeLatency } from './latency-report';
import { routeTemplate } from './route-template';
import { sampleRuntime, startRuntimeMetrics } from './runtime-metrics';

describe('routeTemplate', () => {
  it('is the matched template, not the URL', () => {
    expect(routeTemplate({ baseUrl: '', route: { path: '/v1/notices/:id' } })).toBe(
      '/v1/notices/:id',
    );
    expect(routeTemplate({ baseUrl: '/api', route: { path: '/v1/x' } })).toBe('/api/v1/x');
  });

  it('is undefined before or without a match (404s, middleware answers)', () => {
    expect(routeTemplate({})).toBeUndefined();
    expect(routeTemplate({ route: { path: /regex/ } })).toBeUndefined();
  });
});

describe('sampleRuntime', () => {
  it('reports milliseconds and megabytes, then resets the histogram', () => {
    const histogram = {
      percentile: (p: number) => (p === 50 ? 12_400_000 : 48_000_000), // ns
      max: 95_500_000,
      reset: jest.fn(),
    };
    const sample = sampleRuntime(histogram, () => ({
      rss: 210 * 1024 * 1024,
      heapUsed: 96.5 * 1024 * 1024,
    }));
    expect(sample).toEqual({
      eventLoopP50Ms: 12.4,
      eventLoopP99Ms: 48,
      eventLoopMaxMs: 95.5,
      rssMb: 210,
      heapUsedMb: 96.5,
    });
    expect(histogram.reset).toHaveBeenCalledTimes(1);
  });

  it('logs a sample every interval until stopped', () => {
    jest.useFakeTimers();
    const log = jest.fn();
    const stop = startRuntimeMetrics(log, 60_000);
    jest.advanceTimersByTime(120_000);
    expect(log).toHaveBeenCalledTimes(2);
    expect(log.mock.calls[0][0]).toEqual(
      expect.objectContaining({ eventLoopP99Ms: expect.any(Number), rssMb: expect.any(Number) }),
    );
    stop();
    jest.advanceTimersByTime(120_000);
    expect(log).toHaveBeenCalledTimes(2);
    jest.useRealTimers();
  });
});

describe('summarizeLatency', () => {
  const line = (route: string | undefined, ms: number, method = 'GET') =>
    JSON.stringify({ msg: 'request completed', req: { method }, route, responseTime: ms });

  it('groups by method + route template, with nearest-rank percentiles, slowest p95 first', () => {
    const lines = [
      ...[10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((ms) => line('/v1/notices', ms)),
      line('/v1/notices/:id', 500),
      line('/v1/notices/:id', 700),
      line('/v1/notices', 5, 'POST'),
      'not json',
      JSON.stringify({ msg: 'runtime', eventLoopP99Ms: 3 }),
      line(undefined, 1),
    ];
    expect(summarizeLatency(lines)).toEqual([
      { route: 'GET /v1/notices/:id', count: 2, p50: 500, p95: 700, p99: 700, max: 700 },
      { route: 'GET /v1/notices', count: 10, p50: 50, p95: 100, p99: 100, max: 100 },
      { route: 'POST /v1/notices', count: 1, p50: 5, p95: 5, p99: 5, max: 5 },
    ]);
  });
});
