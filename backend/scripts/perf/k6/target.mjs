/**
 * Where a load run may point, and what it must meet. Plain JavaScript with no
 * k6 imports, so `node --test` can check it (target.test.mjs); the scenarios
 * import it through lib.js.
 *
 * The scenarios write — gate entries, SOS alerts — at 500 virtual users.
 * Against production that pages every guard in a society and takes the API
 * down, so the target must be the local stack, or a host named explicitly in
 * LOAD_ALLOW_HOST (a throwaway box). A marzitech.in host is refused even then.
 */

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', 'host.docker.internal']);
const PRODUCTION = /(^|\.)marzitech\.in$/i;

/** ARCHITECTURE.md §8: p95 under 1.5 s, under 1% of requests failing. */
export const THRESHOLDS = {
  http_req_duration: ['p(95)<1500'],
  http_req_failed: ['rate<0.01'],
};

/**
 * The API root the run will hit (no trailing slash), or a thrown reason.
 * k6 has no WHATWG URL, hence the pattern.
 */
export function assertLocalTarget(baseUrl, allowHost) {
  const match = /^https?:\/\/(\[[^\]]+\]|[^/:?#]+)(:\d+)?(\/[^?#]*)?$/i.exec(baseUrl || '');
  if (!match) throw new Error(`BASE_URL "${baseUrl}" is not an http(s) URL`);
  const host = match[1].toLowerCase();
  const path = (match[3] || '').replace(/\/+$/, '');
  if (PRODUCTION.test(host)) {
    throw new Error(`Refusing to load-test ${host}: that is production. Run the local stack.`);
  }
  if (!LOCAL_HOSTS.has(host) && host !== String(allowHost || '').toLowerCase()) {
    throw new Error(
      `Refusing to load-test ${host}. Use the local stack, or name a throwaway host in LOAD_ALLOW_HOST.`,
    );
  }
  if (!path.endsWith('/v1')) {
    throw new Error(`BASE_URL must be the API root ending in /v1, e.g. http://localhost:3000/v1`);
  }
  return `${baseUrl.slice(0, baseUrl.length - (match[3] || '').length)}${path}`;
}
