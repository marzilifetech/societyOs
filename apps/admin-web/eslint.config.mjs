// The admin console's lint config. The ruleset lives in
// @marzi/eslint-config/next — see packages/eslint-config/lib/rules.js, where
// every rule carries its reason.
//
// This replaces a two-line `compat.extends('next/core-web-vitals')`.
//
// The RATCHET block below is the honest part. Adopting the full ruleset
// produced 1,071 findings; ~470 were auto-fixable (import order, type imports,
// template literals) and have been fixed. What remains is work, not noise — so
// each rule is downgraded to `warn` with today's count recorded, and
// `pnpm lint` runs with `--max-warnings` at the measured baseline. The count may
// only go DOWN.

import next from '@marzi/eslint-config/next';

export default [
  ...next({
    tsconfigRootDir: import.meta.dirname,
    // 35 hex literals across 18 distinct colours here — the smallest of the
    // three apps. Flips to 'error' once tailwind.config.ts reads @marzi/tokens
    // and src/app/globals.css stops hardcoding #821A52 focus rings.
    colourLiterals: 'warn',
    ignores: ['e2e/**', 'playwright-report/**', 'test-results/**', 'vitest.config.mts'],
  }),

  {
    files: ['**/*.{ts,tsx}'],
    rules: {
      // ===== RATCHET — counts measured 2026-12-02, may only go down =====

      // The accessibility debt, and the most valuable entries on this list:
      // an admin console driven by keyboard is how a society manager with RSI
      // does their job. See docs/guidelines/DESIGN-SYSTEM.md §8.
      //
      // Done: every label names its field (`htmlFor` + `useId`), and a heading
      // over a group or over plain text is a <p>. An unlabelled field is now
      // an error, except on the payments pages below.
      'jsx-a11y/label-has-associated-control': 'error',
      // Done too: hand-rolled modals (a click-to-close backdrop <div>) are
      // ui-web Dialog / ConfirmDialog, which trap focus, close on Escape and
      // hand focus back. A clickable <div> is now an error outside payments.
      'jsx-a11y/click-events-have-key-events': 'error',
      'jsx-a11y/no-static-element-interactions': 'error',
      'jsx-a11y/interactive-supports-focus': 'warn',

      // 167. Status-to-label and status-to-badge chains. They become lookup
      // maps when the status→tone map moves into @marzi/ui-core in Phase 2.
      'no-nested-ternary': 'warn',

      // 110. Mostly API response shapes, which is exactly what the generated
      // OpenAPI types replace in Phase 3c.
      '@typescript-eslint/no-explicit-any': 'warn',

      // Done: every `window.confirm` / `prompt` is a design-system dialog
      // (`useConfirm`, `Dialog`) that says what is about to happen and which
      // button is destructive. A new browser dialog is an error. The one left
      // is on the maintenance page, which is payments; see the block below.
      'no-alert': 'error',

      // 17. A genuine bug class — a missing key makes React reuse the wrong row
      // on reorder, which shows up as a form keeping the previous row's input.
      // Highest-value entry here after the a11y rules.
      'react/jsx-key': 'warn',

      // 8, 2, 1, 1. Small real cleanups, batched rather than scattered through
      // a framework diff.
      '@typescript-eslint/no-unused-vars': 'warn',
      '@typescript-eslint/no-shadow': 'warn',
      '@typescript-eslint/no-use-before-define': 'warn',
      'no-param-reassign': 'warn',
      '@next/next/no-img-element': 'warn',
    },
  },
  {
    // Payments: the last browser confirm, unlabelled fields and hand-rolled modal.
    // Changing them is a payments-area edit, which waits for the owner's
    // approval (AGENTS.md, stop-and-ask 2).
    files: ['src/app/(authed)/maintenance/**', 'src/app/(authed)/wallet/**'],
    rules: {
      'no-alert': 'warn',
      'jsx-a11y/label-has-associated-control': 'warn',
      'jsx-a11y/click-events-have-key-events': 'warn',
      'jsx-a11y/no-static-element-interactions': 'warn',
    },
  },
];
