import assert from 'node:assert/strict';
import { test } from 'node:test';

import { assertLocalTarget, THRESHOLDS } from './target.mjs';

/*
 * The load scenarios write (gate entries, SOS alerts) and run 500 virtual
 * users. Aimed at production, they would page every guard in a society and
 * take the API down. What would make these fail: a production or arbitrary
 * remote host accepted, or the pass mark drifting from ARCHITECTURE.md's
 * p95 < 1.5 s.
 */

test('accepts the local stack', () => {
  assert.equal(assertLocalTarget('http://localhost:3000/v1'), 'http://localhost:3000/v1');
  assert.equal(assertLocalTarget('http://127.0.0.1:3000/v1/'), 'http://127.0.0.1:3000/v1');
  assert.equal(
    assertLocalTarget('http://host.docker.internal:3000/v1'),
    'http://host.docker.internal:3000/v1',
  );
});

test('refuses production, even when explicitly allowed', () => {
  assert.throws(() => assertLocalTarget('https://society-dev.marzitech.in/v1'), /production/);
  assert.throws(
    () => assertLocalTarget('https://society-dev.marzitech.in/v1', 'society-dev.marzitech.in'),
    /production/,
  );
  assert.throws(() => assertLocalTarget('https://api.MARZITECH.in/v1', 'api.marzitech.in'));
});

test('refuses any other remote host unless it is named', () => {
  assert.throws(() => assertLocalTarget('http://10.0.0.5:3000/v1'), /LOAD_ALLOW_HOST/);
  assert.equal(assertLocalTarget('http://10.0.0.5:3000/v1', '10.0.0.5'), 'http://10.0.0.5:3000/v1');
  // Naming one host does not open others.
  assert.throws(() => assertLocalTarget('http://10.0.0.6:3000/v1', '10.0.0.5'));
});

test('refuses a URL that is not the versioned API root', () => {
  assert.throws(() => assertLocalTarget(''));
  assert.throws(() => assertLocalTarget('localhost:3000/v1'));
  assert.throws(() => assertLocalTarget('http://localhost:3000'), /\/v1/);
});

test('passes at p95 < 1.5 s with under 1% failed requests', () => {
  assert.deepEqual(THRESHOLDS, {
    http_req_duration: ['p(95)<1500'],
    http_req_failed: ['rate<0.01'],
  });
});
