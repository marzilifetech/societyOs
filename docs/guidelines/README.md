# Marzi Engineering & Design Framework

The rules for how software is written in this repository. Scoped to
`marzi-redesign` (SocietyOS) — the public website `marzi-web-next` is a separate
repo in a different GitHub org and has its own rulebook.

| Document                                               | Answers                                                                                               |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| [RULEBOOK.md](RULEBOOK.md)                             | How do I write this? Naming, imports, types, errors, logging, env, per-target rules, commits.         |
| [STRUCTURE.md](STRUCTURE.md)                           | Where does this file go?                                                                              |
| [ARCHITECTURE.md](ARCHITECTURE.md)                     | What may import what — and the five hard constraints you cannot design around.                        |
| [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md)                   | What colour, size, radius, easing? The source of truth for every visual value.                        |
| [COMPONENTS.md](COMPONENTS.md)                         | Which component do I use, and what rules does it carry? Screen patterns.                              |
| [UX-50PLUS.md](UX-50PLUS.md)                           | How does a screen behave for a 50+ reader? One job, words not colour, confirm vs undo, SOS.           |
| [UNBREAKABLE-UI.md](UNBREAKABLE-UI.md)                 | Every state, the largest text, 320pt, pressing twice, offline — and the definition of done.           |
| [ENGINEERING-PRINCIPLES.md](ENGINEERING-PRINCIPLES.md) | SOLID on this repo's own code, the Airbnb rules mapped to our lint config, composition and hooks.     |
| [NOTIFICATIONS.md](NOTIFICATIONS.md)                   | The reliability contract: how a push travels, categories, quiet hours, APNs, tokens, the push doctor. |
| [TESTING.md](TESTING.md)                               | What must be tested, with which runner, and how to tell a real test from theatre.                     |

Start with [RULEBOOK.md](RULEBOOK.md). If you are an agent, read
[`/AGENTS.md`](../../AGENTS.md) first — it is the short version plus the
landmines.

## Two principles behind all of it

**Every rule carries its reason.** A rule you cannot justify is a rule people
route around. If a rationale here stops being true, change the rule in a PR —
do not quietly ignore it.

**A gate that is red on day one gets switched off.** So every new gate is either
green when it lands or a ratchet that starts at today's number and may only
improve. Coverage, the annotated-route count and the tenancy allowlists all work
this way.

## Status

| Phase | Deliverable                                                                        | State          |
| ----- | ---------------------------------------------------------------------------------- | -------------- |
| 0     | Backend safety net: committed route snapshot, real e2e harness, CI gates           | ✅ done        |
| 1     | This framework: guidelines, `@marzi/eslint-config`, `@marzi/tokens`, real CI gates | ✅ done        |
| 2     | `@marzi/ui-core` / `ui-web` / `ui-native` + per-app strangler migration            | 🚧 in progress |
| 2a    | Design system v2: tokens, the three libraries, admin-web wired (invisibly)         | ✅ done        |
| 2b    | v2 switched on in each app, behind screenshot approval; then screen migration      | ⏳             |
| 3     | Backend: tenancy fail-closed, platform libraries, OpenAPI contract, `admin` split  | ⏳             |

`node scripts/check-docs.mjs` (`pnpm docs:check`, and a CI job) fails when code
cites a section here that does not exist, a guideline links to a missing file,
or a library component has no entry in COMPONENTS.md.
