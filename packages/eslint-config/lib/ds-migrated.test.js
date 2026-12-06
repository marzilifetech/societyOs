// Run: node lib/ds-migrated.test.js (also run by `pnpm test` in this package).
//
// Pins the per-directory design-system ratchet. Colour literals are a capped
// warning app-wide; a directory listed in the app's ds-migrated.json has none
// left, and there a new one is an error. These cases fail if the `dsMigrated`
// globs stop reaching the colour rules, or start reaching files outside them.
const assert = require('node:assert/strict');
const path = require('node:path');

const { ESLint } = require('eslint');

const native = require('../native');

const cwd = path.join(__dirname, '__fixture-root__');
const HEX = "const s = { color: '#67003D' };\nexport default s;\n";

/** Severity of each colour-literal finding for `code` linted as `filePath`. */
async function colourSeverities(config, filePath) {
  const eslint = new ESLint({ cwd, overrideConfigFile: true, overrideConfig: config });
  const [result] = await eslint.lintText(HEX, { filePath: path.join(cwd, filePath) });
  return result.messages
    .filter((m) => m.ruleId === 'no-restricted-syntax' && /colour/i.test(m.message))
    .map((m) => m.severity);
}

(async () => {
  const config = native({ dsMigrated: ['app/budget/**', 'src/hooks/**'] });

  assert.deepEqual(
    await colourSeverities(config, 'app/budget/index.tsx'),
    [2],
    'a colour literal in a migrated directory is an error',
  );
  assert.deepEqual(
    await colourSeverities(config, 'src/hooks/useThing.ts'),
    [2],
    'every listed glob is enforced, not only the first',
  );
  assert.deepEqual(
    await colourSeverities(config, 'app/medical/index.tsx'),
    [1],
    'outside the migrated directories it stays a warning',
  );
  assert.deepEqual(
    await colourSeverities(native({}), 'app/budget/index.tsx'),
    [1],
    'with no ds-migrated list nothing is promoted',
  );
  assert.deepEqual(
    await colourSeverities(
      native({ dsMigrated: ['app/budget/**'], colourLiterals: 'off' }),
      'app/budget/index.tsx',
    ),
    [],
    'colourLiterals: off still switches the rule off everywhere',
  );

  console.log('ds-migrated: all cases pass');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
