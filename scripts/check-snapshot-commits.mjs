#!/usr/bin/env node
/**
 * Enforces the snapshot protocol (docs/guidelines/TESTING.md §4.1).
 *
 * Committed snapshots are the visual contract. A commit that CHANGES or
 * DELETES one must
 *   - contain only snapshot files, and
 *   - be named `test(<scope>): accept visual change — <Component>`,
 * so an intended visual change is reviewed on its own — with before/after
 * screenshots in the PR — and a refactor can never re-record the contract
 * alongside the code that broke it. A NEW snapshot may ship with its new
 * component.
 *
 * Commits from before the protocol are listed, with their reason, in
 * scripts/snapshot-commits.allow.
 *
 * Usage: node scripts/check-snapshot-commits.mjs [<git range>]
 *        (default: origin/main..HEAD)
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ACCEPT_SUBJECT = /^test\([^)]+\): accept visual change — \S/;
const isSnapshot = (path) => path.endsWith('.snap');
/** A–added is fine; M–modified, D–deleted, R–renamed, C–copied are changes. */
const isChange = (status) => status !== 'A';

/** `git log --format=%x1e%H%x1f%s --name-status` → commits with their files. */
export function parseLog(output) {
  return output
    .split('\u001e')
    .filter((record) => record.trim())
    .map((record) => {
      const [header, ...lines] = record.split('\n');
      const [sha, subject] = header.split('\u001f');
      const files = lines
        .filter((line) => line.trim())
        .map((line) => {
          const parts = line.split('\t');
          // A rename or copy lists the old path and then the new one.
          return { status: parts[0], path: parts[parts.length - 1] };
        });
      return { sha, subject, files };
    });
}

/** Problems in the commits, as readable lines; empty when all is well. */
export function checkCommits(commits, allow = new Set()) {
  const problems = [];
  for (const { sha, subject, files } of commits) {
    const changed = files.filter((f) => isSnapshot(f.path) && isChange(f.status));
    if (changed.length === 0 || allow.has(sha)) continue;
    const label = `${sha.slice(0, 7)} "${subject}"`;
    if (files.some((f) => !isSnapshot(f.path))) {
      problems.push(
        `${label} changes snapshots together with other files — commit the accepted snapshots on their own`,
      );
    }
    if (!ACCEPT_SUBJECT.test(subject)) {
      problems.push(
        `${label} changes snapshots; name it "test(<scope>): accept visual change — <Component>"`,
      );
    }
  }
  return problems;
}

/** SHAs from scripts/snapshot-commits.allow: `<sha> <reason>`, `#` comments. */
function readAllowlist() {
  const file = join(dirname(fileURLToPath(import.meta.url)), 'snapshot-commits.allow');
  if (!existsSync(file)) return new Set();
  return new Set(
    readFileSync(file, 'utf8')
      .split('\n')
      .map((line) => line.replace(/#.*/, '').trim().split(/\s+/)[0])
      .filter(Boolean),
  );
}

function main() {
  const range = process.argv[2] ?? 'origin/main..HEAD';
  const log = execFileSync(
    'git',
    ['log', '--format=%x1e%H%x1f%s', '--name-status', '--no-renames', range],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  const problems = checkCommits(parseLog(log), readAllowlist());
  if (problems.length > 0) {
    console.error(`Snapshot protocol (docs/guidelines/TESTING.md §4.1), ${range}:`);
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log(`Snapshot protocol: ${range} is clean.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
