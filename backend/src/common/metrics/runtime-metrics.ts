import { monitorEventLoopDelay } from 'node:perf_hooks';

/** One minute of the process: event-loop delay and memory. */
export type RuntimeSample = {
  eventLoopP50Ms: number;
  eventLoopP99Ms: number;
  eventLoopMaxMs: number;
  rssMb: number;
  heapUsedMb: number;
};

type Histogram = { percentile(p: number): number; max: number; reset(): void };
type Memory = () => { rss: number; heapUsed: number };

const NS_PER_MS = 1e6;
const BYTES_PER_MB = 1024 * 1024;
const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Read the event-loop histogram (nanoseconds) and memory (bytes) as ms and
 * MB, then reset the histogram so each sample covers one interval — not the
 * worst minute since boot.
 */
export function sampleRuntime(histogram: Histogram, memory: Memory): RuntimeSample {
  const { rss, heapUsed } = memory();
  const sample = {
    eventLoopP50Ms: round1(histogram.percentile(50) / NS_PER_MS),
    eventLoopP99Ms: round1(histogram.percentile(99) / NS_PER_MS),
    eventLoopMaxMs: round1(histogram.max / NS_PER_MS),
    rssMb: round1(rss / BYTES_PER_MB),
    heapUsedMb: round1(heapUsed / BYTES_PER_MB),
  };
  histogram.reset();
  return sample;
}

/**
 * Log a RuntimeSample every interval (ARCHITECTURE.md §8: event-loop delay is
 * the number that says whether Node itself is the bottleneck). The timer is
 * unref'd so it never holds the process open. Returns a stop function.
 */
export function startRuntimeMetrics(
  log: (sample: RuntimeSample) => void,
  intervalMs = 60_000,
): () => void {
  const histogram = monitorEventLoopDelay({ resolution: 20 });
  histogram.enable();
  const timer = setInterval(() => log(sampleRuntime(histogram, process.memoryUsage)), intervalMs);
  timer.unref();
  return () => {
    clearInterval(timer);
    histogram.disable();
  };
}
