// Run: node lib/marzi-plugin.test.js (also run by `pnpm test` in this package).
const { RuleTester } = require('eslint');

const plugin = require('./marzi-plugin');

const tester = new RuleTester({ languageOptions: { ecmaVersion: 2022, sourceType: 'module' } });

tester.run('no-constants-is-device', plugin.rules['no-constants-is-device'], {
  valid: [
    "import Constants from 'expo-constants'; const v = Constants.expoConfig;",
    "import * as Device from 'expo-device'; if (Device.isDevice) {}",
    'const Constants = { isDevice: true }; Constants.isDevice;',
  ],
  invalid: [
    {
      code: "import Constants from 'expo-constants'; if (!Constants.isDevice) {}",
      errors: [{ messageId: 'removed' }],
    },
    {
      code: "import C from 'expo-constants'; const { isDevice } = C;",
      errors: [{ messageId: 'removed' }],
    },
    {
      code: "import * as K from 'expo-constants'; K.isDevice;",
      errors: [{ messageId: 'removed' }],
    },
  ],
});

const jsxTester = new RuleTester({
  languageOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

const RN = "import { TextInput, ScrollView, View, Pressable } from 'react-native';";

jsxTester.run('ref-needs-css-interop-off', plugin.rules['ref-needs-css-interop-off'], {
  valid: [
    // The fix: the element opts out of NativeWind's wrapper, so the ref arrives.
    `${RN} <TextInput ref={r} cssInterop={false} />;`,
    `${RN} <ScrollView ref={r} cssInterop={false}>{c}</ScrollView>;`,
    // No ref, nothing to lose.
    `${RN} <TextInput value={v} className="flex-1" />;`,
    // Pressable is memo()'d, which the wrapper forwards a ref through.
    `${RN} <Pressable ref={r} />;`,
    // A TextInput that is not React Native's is none of this rule's business.
    "import { TextInput } from 'react-native-paper'; <TextInput ref={r} />;",
    'const TextInput = (p) => null; <TextInput ref={r} />;',
  ],
  invalid: [
    { code: `${RN} <TextInput ref={r} />;`, errors: [{ messageId: 'refDropped' }] },
    {
      code: `${RN} <ScrollView ref={r}>{c}</ScrollView>;`,
      errors: [{ messageId: 'refDropped' }],
    },
    { code: `${RN} <View ref={r} />;`, errors: [{ messageId: 'refDropped' }] },
    {
      code: "import { TextInput as Field } from 'react-native'; <Field ref={r} />;",
      errors: [{ messageId: 'refDropped' }],
    },
    {
      code: "import * as RN from 'react-native'; <RN.TextInput ref={r} />;",
      errors: [{ messageId: 'refDropped' }],
    },
    // cssInterop={true} is not the opt-out.
    {
      code: `${RN} <TextInput ref={r} cssInterop={true} />;`,
      errors: [{ messageId: 'refDropped' }],
    },
    // Opting out silently ignores class names, so the two cannot be combined.
    {
      code: `${RN} <TextInput ref={r} cssInterop={false} className="flex-1" />;`,
      errors: [{ messageId: 'classNameIgnored' }],
    },
    {
      code: `${RN} <ScrollView ref={r} cssInterop={false} contentContainerClassName="p-4" />;`,
      errors: [{ messageId: 'classNameIgnored' }],
    },
  ],
});

console.log('marzi-plugin: all RuleTester cases pass');
