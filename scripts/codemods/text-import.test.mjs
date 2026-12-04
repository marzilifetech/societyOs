/**
 * Codemod `text-import`: React Native's Text → @marzi/ui-native's Text.
 *
 * ui-native's Text is a drop-in superset (every RN prop works) that draws the
 * brand face for the weight once fonts load. Without the swap, every string
 * with no font class stays in the system face beside Bricolage text.
 *
 * What would make these fail: a file left importing Text from react-native;
 * an alias or an existing ui-native import mangled; an emptied react-native
 * import left behind; type-only imports or files without Text touched.
 *
 * Run: node --test scripts/codemods/text-import.test.mjs
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const { applyTransform } = require('jscodeshift/dist/testUtils');
const transform = require('./text-import.cjs');

// jscodeshift reports "no change" (the transform returned undefined) as ''.
const run = (source) => applyTransform(transform, {}, { source, path: 'Screen.tsx' }) || source;

test('swaps the import, keeping the rest of react-native', () => {
  const out = run(
    [
      "import { Text, View } from 'react-native';",
      '',
      'export const A = () => <View><Text>Hi</Text></View>;',
    ].join('\n'),
  );
  assert.match(out, /import \{ View \} from 'react-native';/);
  assert.match(out, /import \{ Text \} from '@marzi\/ui-native';/);
  assert.match(out, /<Text>Hi<\/Text>/);
});

test('drops an import that only held Text', () => {
  const out = run("import { Text } from 'react-native';\nexport const A = () => <Text>Hi</Text>;");
  assert.doesNotMatch(out, /from 'react-native'/);
  assert.match(out, /import \{ Text \} from '@marzi\/ui-native';/);
});

test('keeps an alias', () => {
  const out = run(
    "import { Text as RNText, View } from 'react-native';\nexport const A = () => <RNText>Hi</RNText>;",
  );
  assert.match(out, /import \{ Text as RNText \} from '@marzi\/ui-native';/);
  assert.match(out, /<RNText>Hi<\/RNText>/);
});

test('joins an existing @marzi/ui-native import', () => {
  const out = run(
    [
      "import { Pressable, Text } from 'react-native';",
      "import { Button } from '@marzi/ui-native';",
      'export const A = () => <Pressable><Text>Hi</Text><Button onPress={f}>Go</Button></Pressable>;',
    ].join('\n'),
  );
  assert.match(out, /import \{ Button, Text \} from '@marzi\/ui-native';/);
  assert.equal(out.match(/@marzi\/ui-native/g).length, 1);
});

test('leaves type-only imports, TextInput and files without Text alone', () => {
  const typesOnly = "import type { TextProps } from 'react-native';\nexport type P = TextProps;";
  assert.equal(run(typesOnly), typesOnly);
  const input =
    "import { TextInput, View } from 'react-native';\nexport const A = () => <TextInput />;";
  assert.equal(run(input), input);
});

test('does nothing when the file already takes Text from @marzi/ui-native', () => {
  const src = "import { Text } from '@marzi/ui-native';\nexport const A = () => <Text>Hi</Text>;";
  assert.equal(run(src), src);
});
