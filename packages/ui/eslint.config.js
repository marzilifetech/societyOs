// Ruleset in @marzi/eslint-config — see packages/eslint-config/lib/rules.js,
// where every rule carries its reason.

const base = require('@marzi/eslint-config/base');

module.exports = [...base({ tsconfigRootDir: __dirname })];
