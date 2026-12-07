/**
 * Shared by the scenarios: the target (local only — target.mjs), the pass
 * mark, the seeded tokens, and requests tagged by route so k6's summary and
 * the server's latency report group the same way.
 */
import { check } from 'k6';
import http from 'k6/http';

import { assertLocalTarget, THRESHOLDS } from './target.mjs';

export const BASE = assertLocalTarget(
  __ENV.BASE_URL || 'http://localhost:3100/v1',
  __ENV.LOAD_ALLOW_HOST,
);

/** Written by seed-load.ts; read once, in k6's init stage. */
export const SEED = JSON.parse(open(__ENV.TOKENS_FILE || '../.load-tokens.local.json'));

/** Ramp to `vus`, hold, ramp down. `VUS` and `HOLD` override from the shell. */
export function options(vus) {
  const target = Number(__ENV.VUS || vus);
  const hold = __ENV.HOLD || '3m';
  return {
    thresholds: THRESHOLDS,
    stages: [
      { duration: '1m', target },
      { duration: hold, target },
      { duration: '30s', target: 0 },
    ],
  };
}

/** A different seeded actor per virtual user, spread evenly. */
export function actor(list) {
  return list[(__VU - 1) % list.length];
}

const auth = (token, extra) => ({
  headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  ...extra,
});

/** One request; `name` is the route template it is reported under. */
export function call(method, path, token, name, body) {
  const res = http.request(
    method,
    `${BASE}${path}`,
    body === undefined ? null : JSON.stringify(body),
    auth(token, { tags: { name } }),
  );
  check(res, { [`${name} is 2xx`]: (r) => r.status >= 200 && r.status < 300 });
  return res;
}

/** What a screen does on open: its reads, in parallel, as the app sends them. */
export function screen(token, reads) {
  const responses = http.batch(
    reads.map(([path, name]) => ['GET', `${BASE}${path}`, null, auth(token, { tags: { name } })]),
  );
  responses.forEach((res, i) =>
    check(res, { [`${reads[i][1]} is 2xx`]: (r) => r.status >= 200 && r.status < 300 }),
  );
  return responses;
}

/** The API's `{ data }` envelope, unwrapped. */
export function body(res) {
  const json = res.json();
  return json && typeof json === 'object' && 'data' in json ? json.data : json;
}
