#!/usr/bin/env node
/**
 * Keeps docs/guidelines honest. Fails when:
 *
 *  1. code cites a guideline section that does not exist — "DESIGN-SYSTEM.md
 *     §6" with no `## 6.` heading. Renumbering a document silently orphans
 *     every comment that points into it; this catches it.
 *  2. a relative link in docs/guidelines points at a file that is not there.
 *  3. a component exported by @marzi/ui-web or @marzi/ui-native has no entry
 *     in COMPONENTS.md. A component nobody can find guidance for gets
 *     re-invented in a screen.
 *
 * Usage: node scripts/check-docs.mjs
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const GUIDELINES = join(ROOT, 'docs', 'guidelines');
const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  '.next',
  '.expo',
  'dist',
  'android',
  'ios',
  'coverage',
  'playwright-report',
  'test-results',
]);
const CODE_EXT = /\.(?:[cm]?[jt]sx?|md)$/;

const problems = [];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    // An app's build/ holds native build output (archives with bundled copies
    // of old code); packages/tokens/build is source, and cites the guidelines.
    if (name === 'build' && relative(ROOT, dir).startsWith('apps')) continue;
    const path = join(dir, name);
    const stat = statSync(path);
    if (stat.isDirectory()) walk(path, out);
    else if (CODE_EXT.test(name)) out.push(path);
  }
  return out;
}

/** "6" → a `## 6.` heading; "3.3" → a `### 3.3` heading. */
function hasSection(doc, section) {
  const escaped = section.replace('.', '\\.');
  const level = section.includes('.') ? '###' : '##';
  return new RegExp(`^${level} ${escaped}[. ]`, 'm').test(doc);
}

// 1. Section references from code and docs into docs/guidelines.
const docs = Object.fromEntries(
  readdirSync(GUIDELINES)
    .filter((f) => f.endsWith('.md'))
    .map((f) => [f, readFileSync(join(GUIDELINES, f), 'utf8')]),
);
const sectionRef = /([A-Z][A-Z0-9-]+\.md) ?§ ?(\d+(?:\.\d+)?)/g;
const allFiles = walk(ROOT);
// Every markdown document in the repo, by file name: a citation of one that
// exists nowhere (a guideline not written yet, or renamed) is a problem too.
const markdownNames = new Set(allFiles.filter((f) => f.endsWith('.md')).map((f) => basename(f)));
for (const file of allFiles) {
  const text = readFileSync(file, 'utf8');
  for (const [, doc, section] of text.matchAll(sectionRef)) {
    if (!markdownNames.has(doc)) {
      problems.push(`${relative(ROOT, file)} cites ${doc} §${section}, and no ${doc} exists`);
      continue;
    }
    if (!(doc in docs)) continue; // a document outside docs/guidelines
    if (!hasSection(docs[doc], section)) {
      problems.push(`${relative(ROOT, file)} cites ${doc} §${section}, which has no such heading`);
    }
  }
}

// 2. Relative links inside docs/guidelines.
const link = /\]\(([^)#\s]+)(?:#[^)]*)?\)/g;
for (const [name, text] of Object.entries(docs)) {
  for (const [, target] of text.matchAll(link)) {
    if (/^[a-z]+:/i.test(target)) continue; // http:, mailto:
    if (!existsSync(resolve(GUIDELINES, target))) {
      problems.push(`docs/guidelines/${name} links to ${target}, which does not exist`);
    }
  }
}

// 3. Every exported component has an entry in COMPONENTS.md.
const componentsDoc = docs['COMPONENTS.md'] ?? '';
if (!componentsDoc) problems.push('docs/guidelines/COMPONENTS.md is missing');
const NOT_COMPONENTS = new Set(['TokensProvider', 'ToastHost']);
for (const pkg of ['ui-web', 'ui-native']) {
  const index = readFileSync(join(ROOT, 'packages', pkg, 'src', 'index.ts'), 'utf8');
  for (const [, names] of index.matchAll(/export \{([^}]+)\}/g)) {
    for (const raw of names.split(',')) {
      const name = raw.trim();
      // Components only: PascalCase values, not `type X`, CONSTANTS or hooks.
      if (!/^[A-Z][a-z]\w*$/.test(name) || NOT_COMPONENTS.has(name)) continue;
      if (!new RegExp(`^#{2,4} .*\\b${name}\\b`, 'm').test(componentsDoc)) {
        problems.push(`@marzi/${pkg} exports ${name}, which has no entry in COMPONENTS.md`);
      }
    }
  }
}

if (problems.length > 0) {
  console.error(`docs/guidelines: ${problems.length} problem(s):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
console.log('docs/guidelines: section references, links and component coverage are all good.');
