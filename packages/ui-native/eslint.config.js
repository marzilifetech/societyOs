// Ruleset in @marzi/eslint-config — see packages/eslint-config/lib/rules.js.

const native = require('@marzi/eslint-config/native');

/**
 * Tailwind utilities that set a SIZE. A class name cannot carry one in this
 * package.
 *
 * NativeWind compiles class names statically, and resident-app swaps the whole
 * token scale at RUNTIME when the user turns on senior mode — different font
 * sizes, different touch targets. So `text-base` or `h-12` here would freeze a
 * size at the default scale and silently break an accessibility feature, with
 * nothing in CI to notice and nothing visible in review.
 *
 * Colour and layout class names are fine and encouraged: they do not change
 * between scales. Sizes come from StyleSheet values and @marzi/tokens.
 *
 * See docs/guidelines/ARCHITECTURE.md §3.3 and DESIGN-SYSTEM.md §6.
 */
const SIZE_UTILITIES = [
  // font size and line height
  'text-(?:xs|sm|base|lg|xl|[2-9]xl)',
  'leading-\\w+',
  // width / height / min / max
  '[wh]-(?:\\d|px|full|screen|auto|\\[)',
  '(?:min|max)-[wh]-\\S+',
  // padding, margin, gap — spacing between things scales with the text in it
  '[pm][trblxy]?-(?:\\d|px|\\[)',
  'gap(?:-[xy])?-(?:\\d|px|\\[)',
  'space-[xy]-(?:\\d|px)',
  // explicit sizes on icons and avatars
  'size-(?:\\d|px|full|\\[)',
];

const SIZE_CLASS_RE = `(?:^|\\s)(?:${SIZE_UTILITIES.join('|')})(?:$|\\s)`;

module.exports = [
  // `colourLiterals: 'error'` from day one. The apps carry the warning-level
  // ratchet because they have 1,446 literals between them; a NEW component in
  // the library has no excuse, and letting one through here would defeat the
  // point of extracting them.
  ...native({ tsconfigRootDir: __dirname, colourLiterals: 'error' }),

  {
    files: ['src/**/*.tsx'],
    rules: {
      // A style object in THIS package is usually derived from `useTokens()`,
      // and a value that comes from a hook cannot be hoisted into
      // `StyleSheet.create`. The rule's reason — an inline object allocates on
      // every render — is real, and the answer here is `useMemo` where a
      // component turns out to be hot, not moving the numbers back into class
      // names where senior mode cannot reach them.
      'react-native/no-inline-styles': 'off',

      'no-restricted-syntax': [
        'error',
        {
          selector: `JSXAttribute[name.name='className'] Literal[value=/${SIZE_CLASS_RE}/]`,
          message:
            'A class name must not carry a SIZE in @marzi/ui-native — NativeWind compiles it statically and senior mode swaps the token scale at runtime, so the size would freeze and break the accessibility feature. Use a StyleSheet value from @marzi/tokens. Colour and layout class names are fine.',
        },
        {
          selector: `JSXAttribute[name.name='className'] TemplateElement[value.raw=/${SIZE_CLASS_RE}/]`,
          message: 'A class name must not carry a SIZE in @marzi/ui-native — see the rule above.',
        },
        {
          selector: 'Literal[value=/^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6,8})$/]',
          message:
            'Raw colour literal. Import the token from @marzi/tokens — see docs/guidelines/DESIGN-SYSTEM.md.',
        },
        {
          selector: 'Literal[value=/^(?:rgb|rgba|hsl|hsla)\\(/]',
          message:
            'Raw colour literal. Import the token from @marzi/tokens — see docs/guidelines/DESIGN-SYSTEM.md.',
        },
      ],
    },
  },
];
