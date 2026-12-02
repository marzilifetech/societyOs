# `@marzi/eslint-config`

The Marzi lint ruleset, as ESLint 9 flat config. Every rule carries the reason
it exists, in a comment next to it. See
[docs/guidelines/RULEBOOK.md](../../docs/guidelines/RULEBOOK.md) for the prose.

## Entry points

| Export                | For                      | Composes                                                       |
| --------------------- | ------------------------ | -------------------------------------------------------------- |
| `./base`              | any TypeScript workspace | Airbnb core + TS + import hygiene                              |
| `./base-type-checked` | new packages             | `base` + the type-aware rules                                  |
| `./react`             | any React workspace      | `base` + react, hooks, a11y, token rules                       |
| `./next`              | `apps/admin-web`         | `react` + `next/core-web-vitals` + the react-native import ban |
| `./native`            | the two Expo apps        | `react` + react-native + the DOM ban                           |
| `./nest`              | `backend`                | `base` + decorator-aware exceptions + tenancy guards           |

Each export is a **function**, so a consumer can pass its own root and ratchet
settings:

```js
// apps/admin-web/eslint.config.mjs
import next from '@marzi/eslint-config/next';

export default next({ tsconfigRootDir: import.meta.dirname, colourLiterals: 'warn' });
```

```js
// packages/tokens/eslint.config.js
const baseTypeChecked = require('@marzi/eslint-config/base-type-checked');

module.exports = baseTypeChecked({ tsconfigRootDir: __dirname });
```

## Why the ruleset is encoded rather than extended

`eslint-config-airbnb` is eslintrc-format only. Loading it through `FlatCompat`
alongside `eslint-config-next` — which is _also_ eslintrc-format — means two
wrapped configs instantiating the same plugins, which produces
"plugin loaded twice" failures. So the Airbnb rules that change code in this
repo are written out in [`lib/rules.js`](lib/rules.js), each with its reason,
and `next/core-web-vitals` is the only compat-wrapped config in the chain.

The side benefit is that the rule list is readable. "We extend Airbnb" tells a
new contributor nothing about what will fail; a commented list tells them
exactly.

## Why type-aware rules are a separate export

`strict-type-checked` is the right target. Turning it on across 91k lines of app
code in one step produces thousands of errors and a gate nobody can land — and a
gate that is red on day one gets switched off.

So `base` is syntax-only and every workspace adopts it today, while
`base-type-checked` adds the type-aware rules and is used by new packages from
day one, where starting strict is free. Legacy workspaces move across one at a
time. The ratchet is at the config level rather than per-rule, which keeps the
rule list honest: a rule is either on for a workspace or it is not.

## The colour-literal ratchet

`react`, `native` and the `no-restricted-syntax` group take a `colourLiterals`
option:

| Value     | Used by                                                             |
| --------- | ------------------------------------------------------------------- |
| `'error'` | `packages/ui-*`, `packages/tokens` — from day one                   |
| `'warn'`  | the three apps — flipping to `error` per directory as each migrates |
| `'off'`   | nothing, currently                                                  |

A blanket error would mean 1,117 failures in `resident-app` alone and would be
switched off within a day. Warnings are capped per workspace by
`--max-warnings <baseline>`, so the count can only go down.
