import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

/*
 * The environment a load-test server and its seed share. The seed truncates
 * every table, and the server must not reach anything real.
 *
 * What would make these fail: a database that is not a throwaway one
 * accepted; a working directory with a .env (whose real credentials the
 * server would load) accepted; a push, payment or error-report credential
 * left in place; the dev Redis database shared.
 */
const here = dirname(fileURLToPath(import.meta.url));
const loadEnv = join(here, 'load-env.cjs');
const clean = mkdtempSync(join(tmpdir(), 'load-env-'));

function run(env, cwd = clean) {
  const res = spawnSync(
    process.execPath,
    ['-e', `require(${JSON.stringify(loadEnv)}); console.log(JSON.stringify(process.env))`],
    { cwd, env: { PATH: process.env.PATH, ...env }, encoding: 'utf8' },
  );
  return res.status === 0
    ? { ok: true, env: JSON.parse(res.stdout) }
    : { ok: false, error: res.stderr };
}

test('defaults to a throwaway database and its own Redis database', () => {
  const r = run({});
  assert.ok(r.ok, r.error);
  assert.match(r.env.DATABASE_URL, /_load_test$/);
  assert.equal(r.env.REDIS_URL, 'redis://127.0.0.1:6379/9');
});

test('refuses a database whose name does not mark it as throwaway', () => {
  const r = run({ LOAD_DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/societyos' });
  assert.equal(r.ok, false);
  assert.match(r.error, /truncates every table/);
  assert.ok(run({ LOAD_DATABASE_URL: 'postgresql://u:p@localhost:5432/x_load' }).ok);
});

test('refuses to run beside a .env, whose credentials the server would load', () => {
  const dir = mkdtempSync(join(tmpdir(), 'load-env-dotenv-'));
  writeFileSync(join(dir, '.env'), 'FIREBASE_SA_BASE64=real\n');
  const r = run({}, dir);
  assert.equal(r.ok, false);
  assert.match(r.error, /\.env/);
});

test('blanks every credential that would reach the outside world', () => {
  const r = run({
    FIREBASE_SA_BASE64: 'real',
    FIREBASE_SERVICE_ACCOUNT: 'real',
    APNS_KEY_P8_BASE64: 'real',
    RAZORPAY_KEY_SECRET: 'real',
    SENTRY_DSN: 'https://real@sentry.io/1',
    AWS_SECRET_ACCESS_KEY: 'real',
  });
  assert.ok(r.ok, r.error);
  for (const key of [
    'FIREBASE_SA_BASE64',
    'FIREBASE_SERVICE_ACCOUNT',
    'APNS_KEY_P8_BASE64',
    'RAZORPAY_KEY_SECRET',
    'SENTRY_DSN',
    'AWS_SECRET_ACCESS_KEY',
  ]) {
    assert.equal(r.env[key], '', key);
  }
  assert.equal(r.env.PUSH_APNS_ENABLED, 'false');
});

test('runs as production does, with JSON logs the latency report can read', () => {
  const r = run({});
  assert.ok(r.ok, r.error);
  assert.equal(r.env.NODE_ENV, 'production');
  assert.equal(r.env.LOG_LEVEL, 'info');
  assert.ok(r.env.CORS_ORIGINS);
});
