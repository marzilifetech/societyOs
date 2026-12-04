/**
 * The snapshot protocol check (TESTING.md §4.1). What it pins: a commit that
 * CHANGES or DELETES a committed snapshot holds only snapshot files and says
 * "accept visual change" in its subject — so a refactor cannot quietly
 * re-record the visual contract alongside the code that broke it. A NEW
 * snapshot, shipped with its new component, is fine anywhere.
 *
 * Run: node --test scripts/
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkCommits, parseLog } from './check-snapshot-commits.mjs';

const ACCEPT = 'test(ui-native): accept visual change — Button';

function commit(subject, files, sha = 'a'.repeat(40)) {
  return { sha, subject, files: files.map(([status, path]) => ({ status, path })) };
}

test('a new snapshot may ship with its new component', () => {
  const problems = checkCommits([
    commit('feat(ui-native): Badge', [
      ['A', 'packages/ui-native/src/Badge.tsx'],
      ['A', 'packages/ui-native/src/__snapshots__/Badge.test.tsx.snap'],
    ]),
  ]);
  assert.deepEqual(problems, []);
});

test('an accepted change, on its own and named, passes', () => {
  const problems = checkCommits([
    commit(ACCEPT, [['M', 'apps/staff-app/__tests__/__snapshots__/ui.test.tsx.snap']]),
  ]);
  assert.deepEqual(problems, []);
});

test('a changed snapshot beside code fails', () => {
  const problems = checkCommits([
    commit(ACCEPT, [
      ['M', 'apps/staff-app/src/components/ui/Button.tsx'],
      ['M', 'apps/staff-app/__tests__/__snapshots__/ui.test.tsx.snap'],
    ]),
  ]);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /together with other files/);
});

test('a changed snapshot without the accept subject fails', () => {
  const problems = checkCommits([
    commit('refactor(staff-app): tidy Button', [
      ['M', 'apps/staff-app/__tests__/__snapshots__/ui.test.tsx.snap'],
    ]),
  ]);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /accept visual change/);
});

test('deleting or renaming a snapshot counts as changing it', () => {
  const problems = checkCommits([
    commit('chore: clean up', [
      ['D', 'apps/resident-app/__tests__/__snapshots__/Old.test.tsx.snap'],
    ]),
    commit('chore: move', [
      ['R100', 'apps/resident-app/__tests__/__snapshots__/New.test.tsx.snap'],
    ]),
  ]);
  assert.equal(problems.length, 2);
});

test('a commit on the allowlist is not re-judged', () => {
  const sha = 'b'.repeat(40);
  const problems = checkCommits(
    [
      commit(
        'feat(tokens): flip the brand',
        [
          ['M', 'packages/tokens/src/brand.ts'],
          ['M', 'apps/resident-app/__tests__/__snapshots__/ThemedButton.snapshot.test.tsx.snap'],
        ],
        sha,
      ),
    ],
    new Set([sha]),
  );
  assert.deepEqual(problems, []);
});

test('reads git log --name-status output, renames included', () => {
  const log = [
    `\u001e${'c'.repeat(40)}\u001ffeat(x): one`,
    '',
    'M\tsrc/a.ts',
    'A\tsrc/__snapshots__/a.test.ts.snap',
    `\u001e${'d'.repeat(40)}\u001f${ACCEPT}`,
    '',
    'R087\tsrc/__snapshots__/old.snap\tsrc/__snapshots__/new.snap',
    '',
  ].join('\n');
  assert.deepEqual(parseLog(log), [
    {
      sha: 'c'.repeat(40),
      subject: 'feat(x): one',
      files: [
        { status: 'M', path: 'src/a.ts' },
        { status: 'A', path: 'src/__snapshots__/a.test.ts.snap' },
      ],
    },
    {
      sha: 'd'.repeat(40),
      subject: ACCEPT,
      files: [{ status: 'R087', path: 'src/__snapshots__/new.snap' }],
    },
  ]);
});
