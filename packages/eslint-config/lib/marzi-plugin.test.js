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

console.log('marzi-plugin: all RuleTester cases pass');
