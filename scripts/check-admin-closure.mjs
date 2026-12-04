#!/usr/bin/env node
/**
 * Fails when admin-web's DECLARED dependency closure reaches react-native.
 *
 * Why: amplify.yml installs only `--filter @societyos/admin-web...`, because a
 * full-workspace install OOMs Next.js "Collecting build traces". A dependency
 * path from admin-web to react-native (say, a shared UI package importing
 * ui-native) would break the production web deploy. See AGENTS.md, constraint 1.
 *
 * Only `dependencies`, `devDependencies` and `optionalDependencies` are
 * walked. `pnpm ls` also reports `unsavedDependencies` — packages that merely
 * sit in the hoisted root node_modules of a full local install — and those are
 * not part of what Amplify installs.
 *
 * Usage:
 *   node scripts/check-admin-closure.mjs              # runs `pnpm ls`
 *   node scripts/check-admin-closure.mjs --json f.json # checks a saved listing
 */

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const FORBIDDEN = /^react-native$/;
const DECLARED = ['dependencies', 'devDependencies', 'optionalDependencies'];

function listing() {
  const i = process.argv.indexOf('--json');
  if (i !== -1) return JSON.parse(readFileSync(process.argv[i + 1], 'utf8'));
  const out = execFileSync(
    'pnpm',
    ['ls', '--filter', '@societyos/admin-web...', '--depth', 'Infinity', '--json'],
    { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 },
  );
  return JSON.parse(out);
}

function findPaths(node, path, found, seen) {
  for (const section of DECLARED) {
    for (const [name, dep] of Object.entries(node[section] ?? {})) {
      const id = dep?.from ?? name;
      const next = [...path, id];
      if (FORBIDDEN.test(id)) {
        found.push(next.join(' > '));
        continue;
      }
      const key = `${id}@${dep?.version ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      findPaths(dep ?? {}, next, found, seen);
    }
  }
}

const found = [];
for (const project of listing()) findPaths(project, [project.name], found, new Set());

if (found.length > 0) {
  console.error('admin-web must never depend on react-native (AGENTS.md, constraint 1):');
  for (const p of found.slice(0, 20)) console.error(`  ${p}`);
  process.exit(1);
}
console.log('admin-web dependency closure is free of react-native.');
