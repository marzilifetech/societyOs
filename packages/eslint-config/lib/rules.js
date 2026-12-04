// Rule groups shared by every target config.
//
// Each rule below is here because it changes code in THIS repo, and each one
// carries the reason. If a rationale stops being true, delete the rule — a rule
// nobody can justify is a rule people route around.
//
// Provenance: the "Airbnb core" group is the subset of the Airbnb JavaScript
// style guide that actually bites here. We encode the ruleset rather than
// extending `eslint-config-airbnb`, because that package is eslintrc-only and
// conflicts with `eslint-config-next`. See docs/guidelines/RULEBOOK.md.

/**
 * The hex/rgb colour-literal ban. See docs/guidelines/DESIGN-SYSTEM.md.
 *
 * A colour literal in a component is a token that escaped. `resident-app`
 * carries 1,117 of them across 126 distinct colours — four different values
 * all meaning "danger". This is an error in packages/ui-* from day one and a
 * warning in the apps, flipping to error per-directory as each is migrated,
 * because a blanket error on 1,117 lines would be switched off within a day.
 */
const NO_COLOUR_LITERALS = [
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
];

/**
 * An inline type on an `@Body()` parameter. The global ValidationPipe can only
 * validate a class, so `@Body() body: { status: string }` validates nothing.
 * Shared with nest.js; its RuleTester cases are in nest-rules.test.js.
 *
 * A parameter's decorators are CHILDREN of the parameter node. The first
 * version of this selector looked for the decorator as a sibling, matched
 * nothing, and let 42 inline bodies through while documented as an error.
 */
const INLINE_BODY_SELECTOR =
  'Identifier:has(> Decorator[expression.callee.name="Body"]) > TSTypeAnnotation > TSTypeLiteral';

/** Airbnb core rules that change code in this repo. */
const airbnbCore = {
  // Mutating a parameter makes a function's effect invisible at the call site.
  // `props: true` is the Airbnb setting and it is the one that matters in React
  // code, where mutating props is a silent render bug.
  'no-param-reassign': ['error', { props: true }],

  // A `let` that is never reassigned is a reader asking "where does this
  // change?" and finding nothing. Auto-fixable.
  'prefer-const': 'error',

  // Reading two levels of ternary is reading a truth table written sideways.
  'no-nested-ternary': 'error',

  // `const { a } = obj` over `const a = obj.a` — shorter, and it makes adding a
  // second field a one-token change instead of a new line.
  //
  // Declarations only. Airbnb's own config exempts AssignmentExpression, and
  // for good reason: on a conditional assignment like
  // `if (o.code) code = o.code;` the rule suggests `({ code } = o)`, which is
  // both uglier and semantically different — it assigns undefined rather than
  // leaving the previous value alone.
  'prefer-destructuring': [
    'error',
    {
      VariableDeclarator: { array: false, object: true },
      AssignmentExpression: { array: false, object: false },
    },
    { enforceForRenamedProperties: false },
  ],

  // == does type coercion nobody remembers the table for. `null` is exempted so
  // `x != null` stays available as the "neither null nor undefined" idiom.
  eqeqeq: ['error', 'always', { null: 'ignore' }],

  // Shadowing a name means two different values answer to it in one file.
  'no-shadow': 'off', // the base rule misfires on TS enums and overloads
  '@typescript-eslint/no-shadow': 'error',

  // An empty catch is how this repo's optional-module loader became able to
  // silently disable tenant isolation. See docs/guidelines/RULEBOOK.md §6.1.
  'no-empty': ['error', { allowEmptyCatch: false }],

  // `throw 'string'` loses the stack trace, which is the only part of an error
  // anyone reads.
  'no-throw-literal': 'off',
  '@typescript-eslint/only-throw-error': 'off', // needs type info; on in base-type-checked

  'no-else-return': ['error', { allowElseIf: false }],
  'no-lonely-if': 'error',
  'no-unneeded-ternary': 'error',
  'no-useless-return': 'error',
  'no-useless-concat': 'error',
  'no-useless-rename': 'error',
  'object-shorthand': ['error', 'always'],
  'prefer-template': 'error',
  // `allowNamedFunctions` matters: `forwardRef(function Button(props, ref) {…})`
  // is how a forwardRef component gets a display name, and the plain rule
  // rewrites it to an anonymous arrow — which shows up as "Anonymous" in React
  // DevTools and trips react/display-name. --fix did exactly that to Button,
  // Input and Textarea on the first run.
  'prefer-arrow-callback': ['error', { allowNamedFunctions: true }],
  'prefer-spread': 'error',
  'prefer-rest-params': 'error',
  'no-var': 'error',
  'one-var': ['error', 'never'],
  radix: 'error',
  yoda: 'error',

  // `delete` on an object makes it a dictionary in V8's eyes and deoptimises
  // every later access.
  'no-delete-var': 'error',

  // These are real bug classes, not style.
  'array-callback-return': ['error', { allowImplicit: true }],
  'no-await-in-loop': 'warn', // sometimes genuinely wanted; make it visible
  'no-promise-executor-return': 'error',
  'no-return-assign': ['error', 'always'],
  'no-self-compare': 'error',
  'no-unmodified-loop-condition': 'error',
  'no-unreachable-loop': 'error',
  'require-atomic-updates': 'warn',

  // Diagnostics go through each target's logger. warn/error stay available for
  // conditions that must surface in production. CLI scripts are exempted per
  // target config — stdout is their interface.
  'no-console': ['error', { allow: ['warn', 'error'] }],

  // Debug leftovers.
  'no-debugger': 'error',
  'no-alert': 'error',

  // A bare TODO with no owner is a wish. Not an error, because a visible TODO
  // beats a silent one.
  'no-warning-comments': ['warn', { terms: ['fixme', 'xxx'], location: 'start' }],
};

/** TypeScript rules. None of these need type information. */
const typescript = {
  '@typescript-eslint/no-explicit-any': 'error',
  '@typescript-eslint/no-unused-vars': [
    'error',
    { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
  ],

  // Type imports are erased at build time. Making them explicit keeps
  // accidental value imports out of client bundles — smaller first load on
  // admin-web, and on Expo it stops a module being pulled into the Hermes
  // bundle for the sake of an interface.
  '@typescript-eslint/consistent-type-imports': [
    'error',
    { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
  ],

  // NOT enforced: `consistent-type-definitions`. RULEBOOK.md §5.5 says prefer
  // `type` for object shapes and `interface` where you genuinely mean to extend
  // a library's types — that is a judgement call, and a rule that picks one
  // would contradict the written guidance while rewriting every DTO in the
  // backend. The no-`I`-prefix rule below is the part that is mechanical.

  // The name should say what a thing is. `IUser` and `UserType` say only that
  // someone was unsure.
  '@typescript-eslint/naming-convention': [
    'error',
    { selector: 'typeLike', format: ['PascalCase'] },
    { selector: 'interface', format: ['PascalCase'], custom: { regex: '^I[A-Z]', match: false } },
    { selector: 'enumMember', format: ['PascalCase', 'UPPER_CASE'] },
    {
      selector: 'variable',
      format: ['camelCase', 'PascalCase', 'UPPER_CASE'],
      leadingUnderscore: 'allow',
    },
    // `leadingUnderscore: 'allow'` carries real weight: `__resetFooForTests()`
    // is the house pattern for a module-state reset that only the Jest suite
    // calls, and the double underscore is what marks it as not-public.
    {
      selector: 'function',
      format: ['camelCase', 'PascalCase'],
      leadingUnderscore: 'allowSingleOrDouble',
    },
    // A destructured name is the *source's* name, not ours —
    // `const { UNSAFE_getByType } = render(...)` is React Testing Library's
    // API, and renaming it to satisfy a case rule would break the call.
    { selector: 'variable', modifiers: ['destructured'], format: null },
    // Object literal keys are data — API payloads, CSS-in-JS, i18n catalogues,
    // Prisma `where` clauses. Enforcing a case on them is noise.
    { selector: 'objectLiteralProperty', format: null },
    { selector: 'typeProperty', format: null },
  ],

  '@typescript-eslint/no-non-null-asserted-optional-chain': 'error',
  '@typescript-eslint/no-unnecessary-type-constraint': 'error',
  '@typescript-eslint/no-useless-empty-export': 'error',
  '@typescript-eslint/prefer-as-const': 'error',
  '@typescript-eslint/prefer-literal-enum-member': 'error',
  '@typescript-eslint/no-empty-object-type': ['error', { allowInterfaces: 'with-single-extends' }],

  // The base rules these replace misfire on TS syntax.
  'no-unused-vars': 'off',
  'no-redeclare': 'off',
  '@typescript-eslint/no-redeclare': 'error',
  'no-dupe-class-members': 'off',
  '@typescript-eslint/no-dupe-class-members': 'error',
  'no-use-before-define': 'off',
  '@typescript-eslint/no-use-before-define': [
    'error',
    { functions: false, classes: false, typedefs: false, enums: false },
  ],
};

/**
 * Always import through the `@/` alias. A relative parent path breaks the moment
 * a file moves, and hides cross-feature coupling behind a count of dots. Sibling
 * imports (`./Foo`) stay allowed.
 *
 * Applied by the app configs only — see the note on `no-restricted-imports`
 * below for why the backend is exempt.
 */
const NO_PARENT_IMPORTS = {
  group: ['../*'],
  message: 'Use the @/ alias instead of a relative parent import.',
};

/** Workspace packages on their way out. */
const DEPRECATED_PACKAGES = [
  {
    group: ['@societyos/theme', '@societyos/theme/*'],
    message:
      '@societyos/theme is deprecated — import from @marzi/tokens. See docs/guidelines/DESIGN-SYSTEM.md.',
  },
  {
    group: ['@societyos/ui', '@societyos/ui/*'],
    message: '@societyos/ui was deleted in Phase 2 — use @marzi/ui-web or @marzi/ui-native.',
  },
];

/** Import hygiene. */
const imports = {
  // Three groups, blank line between, alphabetised within each. Auto-fixable,
  // so it costs no review time and ends the "where does this import go"
  // question permanently.
  'import/order': [
    'error',
    {
      groups: [['builtin', 'external'], 'internal', ['parent', 'sibling', 'index']],
      pathGroups: [
        { pattern: '@marzi/**', group: 'internal', position: 'before' },
        { pattern: '@societyos/**', group: 'internal', position: 'before' },
        { pattern: '@/**', group: 'internal' },
      ],
      pathGroupsExcludedImportTypes: ['builtin'],
      'newlines-between': 'always',
      alphabetize: { order: 'asc', caseInsensitive: true },
    },
  ],

  // Two import statements from one module are two places to edit.
  'import/no-duplicates': 'error',

  // An import that resolves only because pnpm hoisted it is a build that breaks
  // on someone else's machine. `.npmrc` here sets shamefully-hoist=true, which
  // makes this failure mode the default rather than the exception.
  'import/no-extraneous-dependencies': [
    'error',
    {
      devDependencies: [
        '**/*.test.*',
        '**/*.spec.*',
        '**/*.config.*',
        '**/scripts/**',
        '**/test/**',
        '**/__tests__/**',
        '**/__mocks__/**',
        '**/jest.setup.*',
      ],
      optionalDependencies: false,
    },
  ],

  'import/no-self-import': 'error',
  'import/no-cycle': ['error', { maxDepth: 4, ignoreExternal: true }],
  'import/no-useless-path-segments': ['error', { noUselessIndex: true }],
  'import/newline-after-import': 'error',
  'import/first': 'error',

  // `export default { … }` of a config object is fine; a default-exported
  // anonymous function is a stack frame with no name.
  'import/no-anonymous-default-export': 'warn',

  // Deprecated workspace packages. The @/-alias rule is NOT here: it belongs to
  // the three apps, which define `@/*`. The backend deliberately does not —
  // NestJS convention is relative imports, there is no paths alias in
  // backend/tsconfig.json, and applying the ban there flagged 533 call sites
  // for a rule the workspace cannot satisfy. See RULEBOOK.md §4.1.
  'no-restricted-imports': ['error', { patterns: [...DEPRECATED_PACKAGES] }],
};

const prettierCompat = {
  // Prettier owns formatting. These are the stylistic rules Airbnb specifies
  // that would fight it; eslint-config-prettier turns off the rest.
  curly: ['error', 'multi-line'],
};

module.exports = {
  INLINE_BODY_SELECTOR,
  NO_COLOUR_LITERALS,
  NO_PARENT_IMPORTS,
  DEPRECATED_PACKAGES,
  airbnbCore,
  typescript,
  imports,
  prettierCompat,
};
