/**
 * Codemod `hex-to-token`: hard-coded colours → design-system roles.
 *
 * What would make these fail: a colour mapped by its value alone when its
 * property says otherwise (gray-400 TEXT is muted ink; the same grey as a
 * SHADOW is not a role); a white page left white on the ivory canvas, or a
 * white card turned ivory; a decorative tint or a shadow rewritten; an import
 * missing, duplicated, or clashing with a local `palette`; quotes and
 * formatting disturbed.
 *
 * Run: node --test scripts/codemods/hex-to-token.test.mjs
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const { applyTransform } = require('jscodeshift/dist/testUtils');
const transform = require('./hex-to-token.cjs');

const run = (source) => applyTransform(transform, {}, { source, path: 'Screen.tsx' }) || source;
const IMPORT = "import { palette } from '@marzi/tokens/native';";

test('maps by the property: text, surface, border', () => {
  const out = run(
    "const s = { title: { color: '#111827' }, hint: { color: '#9CA3AF' }, box: { backgroundColor: '#F3F4F6', borderColor: '#E5E7EB' } };",
  );
  assert.match(out, /title: \{ color: palette\.foreground \}/);
  assert.match(out, /hint: \{ color: palette\['muted-foreground'\] \}/);
  assert.match(out, /backgroundColor: palette\.muted, borderColor: palette\.border/);
  assert.ok(out.startsWith(IMPORT));
});

test('the old brand is the maroon role, as fill and as text', () => {
  const out = run("const s = { a: { backgroundColor: '#821A52' }, b: { color: '#821a52' } };");
  assert.match(out, /backgroundColor: palette\.primary \}/);
  assert.match(out, /color: palette\['primary-ink'\] \}/);
});

test('the old brand in a plain constant is still the brand; other constants are left', () => {
  const out = run(
    "const ACCENT = '#821A52';\nconst OTHER = '#6B7280';\nexport const BOOT_BACKGROUND = '#6E0043';",
  );
  assert.match(out, /const ACCENT = palette\.primary;/);
  assert.match(out, /const OTHER = '#6B7280';/);
  // The native splash colour must keep matching app.json.
  assert.match(out, /BOOT_BACKGROUND = '#6E0043';/);
});

test('a white page becomes the canvas; a white card stays a card', () => {
  const out = run(
    [
      "const A = () => <SafeAreaView style={{ flex: 1, backgroundColor: '#FFFFFF' }}><View style={styles.card} /></SafeAreaView>;",
      "const styles = { page: { flex: 1, backgroundColor: '#FFF' }, card: { backgroundColor: '#FFFFFF', borderRadius: 16 } };",
    ].join('\n'),
  );
  assert.match(out, /<SafeAreaView style=\{\{ flex: 1, backgroundColor: palette\.background \}\}>/);
  assert.match(out, /page: \{ flex: 1, backgroundColor: palette\.background \}/);
  assert.match(out, /card: \{ backgroundColor: palette\.card, borderRadius: 16 \}/);
});

test('JSX attribute strings become expressions; ternaries map each side', () => {
  const out = run(
    'const A = ({ on }) => <Ionicons name="x" color="#9CA3AF" style={{ color: on ? \'#821A52\' : \'#6B7280\' }} />;',
  );
  assert.match(out, /color=\{palette\['muted-foreground'\]\}/);
  assert.match(out, /color: on \? palette\['primary-ink'\] : palette\['muted-foreground'\]/);
});

test('status text takes the tone ink; switch tracks read their parent attribute', () => {
  const out = run(
    "const A = () => <Switch trackColor={{ false: '#E5E7EB', true: '#821A52' }} />;\nconst s = { err: { color: '#DC2626' } };",
  );
  assert.match(out, /trackColor=\{\{ false: palette\.border, true: palette\.primary \}\}/);
  assert.match(out, /err: \{ color: tones\.danger\.ink \}/);
  assert.match(out, /import \{ palette, tones \} from '@marzi\/tokens\/native';/);
});

test('leaves shadows, decorative tints, gradients, white text and unknown colours alone', () => {
  const src = [
    "const s = { card: { shadowColor: '#000' }, tile: { tint: '#7C3AED', iconBg: '#EDE9FE' }, on: { color: '#FFFFFF' } };",
    "const A = () => <LinearGradient colors={['#821A52', '#5B0F39']} />;",
    "const odd = { color: '#123456' };",
  ].join('\n');
  assert.equal(run(src), src);
});

test('joins an existing tokens import, and aliases around a local palette', () => {
  const joined = run(
    "import { BRICOLAGE } from '@marzi/tokens/native';\nconst s = { a: { color: '#111827' } };",
  );
  assert.match(joined, /import \{ BRICOLAGE, palette \} from '@marzi\/tokens\/native';/);
  assert.equal(joined.match(/@marzi\/tokens\/native/g).length, 1);

  const aliased = run("const palette = ['red'];\nconst s = { a: { color: '#111827' } };");
  assert.match(aliased, /import \{ palette as dsPalette \} from '@marzi\/tokens\/native';/);
  assert.match(aliased, /color: dsPalette\.foreground/);
});
