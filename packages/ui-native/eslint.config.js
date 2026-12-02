// Ruleset in @marzi/eslint-config — see packages/eslint-config/lib/rules.js.
//
// `colourLiterals: 'error'` from day one. The apps carry the warning-level
// ratchet because they have 1,446 literals between them; a NEW component in the
// library has no excuse, and letting one through here would defeat the point of
// extracting them.

const native = require('@marzi/eslint-config/native');

module.exports = [...native({ tsconfigRootDir: __dirname, colourLiterals: 'error' })];
