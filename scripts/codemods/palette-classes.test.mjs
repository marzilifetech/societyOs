/**
 * Codemod `palette-classes`: raw Tailwind palette classes → design-system roles.
 *
 * What would make these fail: a grey that should be a role left raw; a white
 * PAGE left white on the ivory canvas (or a white CARD turned ivory); a
 * `dark:` class rewritten (staff keeps explicit dark pairs); a variant prefix
 * or opacity suffix lost; a string that merely contains a class name changed.
 *
 * Run: node --test scripts/codemods/palette-classes.test.mjs
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const { applyTransform } = require('jscodeshift/dist/testUtils');
const transform = require('./palette-classes.cjs');

const run = (source) => applyTransform(transform, {}, { source, path: 'Screen.tsx' }) || source;
const classOf = (out) => out.match(/className="([^"]*)"/)[1];

test('greys become the text, border and surface roles', () => {
  const out = run(
    'const A = () => <View className="bg-gray-50 border border-gray-200"><Text className="text-gray-900">a</Text><Text className="text-gray-500">b</Text></View>;',
  );
  assert.match(out, /className="bg-background border border-border"/);
  assert.match(out, /className="text-foreground"/);
  assert.match(out, /className="text-muted-foreground"/);
});

test('light grey text becomes readable muted text (gray-400 failed AA)', () => {
  assert.equal(
    classOf(run('const A = () => <Text className="text-xs text-gray-400">a</Text>;')),
    'text-xs text-muted-foreground',
  );
});

test('a white page becomes the canvas; a white card stays a card', () => {
  assert.equal(
    classOf(run('const A = () => <SafeAreaView className="flex-1 bg-white">x</SafeAreaView>;')),
    'flex-1 bg-background',
  );
  assert.equal(
    classOf(run('const A = () => <View className="flex-1 bg-white">x</View>;')),
    'flex-1 bg-background',
  );
  assert.equal(
    classOf(run('const A = () => <View className="flex-1 rounded-2xl bg-white p-4">x</View>;')),
    'flex-1 rounded-2xl bg-card p-4',
  );
  assert.equal(
    classOf(run('const A = () => <View className="bg-white p-4">x</View>;')),
    'bg-card p-4',
  );
});

test('status colours become tones', () => {
  assert.equal(
    classOf(
      run('const A = () => <View className="bg-red-50 border-red-200"><Text>x</Text></View>;'),
    ),
    'bg-tone-danger border-tone-danger-border',
  );
  assert.match(
    run("const s = { ok: 'bg-green-100 text-green-700' };"),
    /'bg-tone-success text-tone-success-ink'/,
  );
});

test('keeps variant prefixes and opacity, and leaves dark: classes alone', () => {
  assert.equal(
    classOf(
      run(
        'const A = () => <View className="active:bg-gray-100 bg-gray-50/80 dark:bg-gray-900">x</View>;',
      ),
    ),
    'active:bg-muted bg-background/80 dark:bg-gray-900',
  );
});

test('rewrites the static parts of template literals', () => {
  const out = run(
    'const A = ({ on }) => <View className={`px-4 ${on ? "bg-primary-500" : "bg-gray-100"} text-gray-700`} />;',
  );
  assert.match(out, /`px-4 \$\{on \? "bg-primary-500" : "bg-muted"\} text-foreground`/);
});

test('leaves brand ramps, white text and other strings alone', () => {
  const src =
    'const A = () => <Text className="text-white bg-primary-500">x</Text>;\nconst msg = \'gray-500 is a colour\';';
  assert.equal(run(src), src);
});
