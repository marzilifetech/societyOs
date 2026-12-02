// Ruleset in @marzi/eslint-config — see packages/eslint-config/lib/rules.js,
// where every rule carries its reason.
//
// This package takes `base-type-checked` from day one: there is no legacy to
// grandfather in a package that did not exist yesterday, and starting strict is
// only free once.

const baseTypeChecked = require('@marzi/eslint-config/base-type-checked');

module.exports = [
  ...baseTypeChecked({ tsconfigRootDir: __dirname }),
  {
    // generated/ is machine-written. Its own header says not to edit it, and
    // linting it would mean the lint rules shape the generator's output rather
    // than the other way round.
    ignores: ['generated/**'],
  },
  {
    // The generator writes files and reports what it wrote; stdout is part of
    // its contract with CI.
    files: ['build/**/*.ts'],
    rules: { 'no-console': 'off' },
  },
];
