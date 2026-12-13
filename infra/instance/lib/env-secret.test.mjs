// Run: node --test infra/instance/lib/env-secret.test.mjs (also run by `pnpm test:scripts`).
//
// What would make these fail: the key not reaching the secret or the env
// file; another setting lost or reordered; either file readable by anyone
// but the owner; the key printed on stdout or stderr, where it would land in
// a terminal's scrollback or a CI log.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { mergeSecret, parseSecret, toEnvFile } from './env-secret.mjs';

const CLI = fileURLToPath(new URL('./env-secret.mjs', import.meta.url));
const KEY = 'ck_live_7f3a9b2c4d5e6f708192a3b4c5d6e7f8';
const SECRET = {
  DATABASE_URL: 'postgresql://db/x',
  JWT_SECRET: 'j'.repeat(32),
  REDIS_URL: 'redis://r',
};

function run(secret, value = KEY) {
  const dir = mkdtempSync(join(tmpdir(), 'env-secret-'));
  const input = join(dir, 'sec.json');
  writeFileSync(input, JSON.stringify(secret));
  const out = { json: join(dir, 'sec_new.json'), env: join(dir, 'backend.env') };
  const res = spawnSync(process.execPath, [CLI, input, out.json, out.env, 'MARZI_CHANNEL_KEY'], {
    env: { ...process.env, SECRET_VALUE: value },
    encoding: 'utf8',
  });
  return { res, out };
}

test('adds the key to the secret and to the env file', () => {
  const { res, out } = run(SECRET);
  assert.equal(res.status, 0, res.stderr);
  assert.equal(JSON.parse(readFileSync(out.json, 'utf8')).MARZI_CHANNEL_KEY, KEY);
  assert.match(readFileSync(out.env, 'utf8'), new RegExp(`^MARZI_CHANNEL_KEY=${KEY}$`, 'm'));
});

test('replaces an existing key in place', () => {
  const merged = mergeSecret(
    { A: '1', MARZI_CHANNEL_KEY: 'old', B: '2' },
    'MARZI_CHANNEL_KEY',
    KEY,
  );
  assert.deepEqual(Object.entries(merged), [
    ['A', '1'],
    ['MARZI_CHANNEL_KEY', KEY],
    ['B', '2'],
  ]);
  assert.equal(toEnvFile(merged).match(/MARZI_CHANNEL_KEY=/g).length, 1);
});

test('leaves every other setting as it was, in order', () => {
  const { out } = run(SECRET);
  const lines = readFileSync(out.env, 'utf8').trimEnd().split('\n');
  assert.deepEqual(lines, [
    'DATABASE_URL=postgresql://db/x',
    `JWT_SECRET=${'j'.repeat(32)}`,
    'REDIS_URL=redis://r',
    `MARZI_CHANNEL_KEY=${KEY}`,
  ]);
});

test('writes both files readable by the owner only (600)', () => {
  const { out } = run(SECRET);
  assert.equal(statSync(out.json).mode & 0o777, 0o600);
  assert.equal(statSync(out.env).mode & 0o777, 0o600);
});

test('refuses an empty key or one with whitespace, and writes nothing', () => {
  for (const bad of ['', 'abc def', 'abc\nINJECTED=1']) {
    const { res, out } = run(SECRET, bad);
    assert.notEqual(res.status, 0, `accepted ${JSON.stringify(bad)}`);
    assert.ok(!existsSync(out.json) && !existsSync(out.env), 'wrote a file for a refused key');
  }
  assert.throws(() => mergeSecret(SECRET, 'MARZI_CHANNEL_KEY', 'a\nB=1'));
  assert.throws(() => mergeSecret(SECRET, 'lower-case', KEY));
});

test('the key never appears on stdout or stderr', () => {
  const ok = run(SECRET);
  assert.ok(!ok.res.stdout.includes(KEY) && !ok.res.stderr.includes(KEY));
  // …nor when it is refused.
  const refused = run(SECRET, `${KEY} trailing`);
  assert.ok(!refused.res.stdout.includes(KEY) && !refused.res.stderr.includes(KEY));
});

test('a malformed secret is refused without quoting it', () => {
  // V8 quotes the start of input it cannot parse ("hunter2 {…" is not valid JSON).
  assert.throws(
    () => parseSecret('hunter2 {"DATABASE_URL":"postgresql://db"}'),
    (err) => !err.message.includes('hunter2'),
  );
  assert.throws(() => parseSecret('[1,2]'), /not a JSON object/);
});
