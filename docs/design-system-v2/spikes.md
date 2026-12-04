# Design system v2 — Phase 0 spikes

Findings that the token and component work depends on. Each item says how it
was checked, so it can be re-checked when a dependency moves.

## (a) Bricolage Grotesque for Expo — **confirmed**

- `@expo-google-fonts/bricolage-grotesque@0.4.1` exists on npm, the same 0.4.x
  line as the `@expo-google-fonts/lato` / `montserrat` packages both apps
  already load through `useFonts`, so it works with Expo 54 / expo-font 14 in
  the same way.
- Weights shipped (each a static `.ttf`): 200 ExtraLight, 300 Light,
  400 Regular, 500 Medium, 600 SemiBold, 700 Bold, 800 ExtraBold.
- `useFonts` keys, which are also the `fontFamily` names on both platforms:
  `BricolageGrotesque_400Regular`, `BricolageGrotesque_500Medium`,
  `BricolageGrotesque_600SemiBold`, `BricolageGrotesque_700Bold`,
  `BricolageGrotesque_800ExtraBold` (200/300 are not used: thin strokes fail
  this audience).
- admin-web loads the same family with `next/font/google`
  (`Bricolage_Grotesque`), no package needed.

Checked by downloading the npm tarball into an isolated folder and reading
`index.js` and the `.ttf` files.

## (b) OpenType features and coverage — **confirmed**

Read from the `GSUB`/`GPOS` feature lists and the `cmap` of
`BricolageGrotesque_400Regular.ttf`:

| Question                    | Answer                                                | Consequence                                                                                                                                                                |
| --------------------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tabular figures (`tnum`)    | **Yes** (also `lnum`, `onum`, `pnum`, `frac`, `case`) | The `numeric` text role uses `fontVariant: ['tabular-nums']` (RN, both platforms) and `font-variant-numeric: tabular-nums` (web) so amounts, OTP digits and times line up. |
| Kerning (`kern`)            | Yes                                                   | —                                                                                                                                                                          |
| Rupee sign `₹` (U+20B9)     | **Yes**                                               | INR formatting can use the brand face.                                                                                                                                     |
| Devanagari (Hindi, Marathi) | **No**                                                | Script-aware typography is required (below).                                                                                                                               |
| Kannada, Tamil, Telugu      | **No**                                                | Same.                                                                                                                                                                      |

**Script rule.** staff-app ships `en`, `hi`, `kn`, `ta`, `te`, `mr`. For the
five Indic languages the `Text` primitive uses the system family (no
`fontFamily`), so the OS's Noto fonts render the whole string with metrics
made for them, and multiplies line height by 1.15. Mixing Bricolage metrics
with fallback Indic glyphs is what clips tall matras.

## (c) NativeWind CSS-variable dark mode in staff-app — **deferred to app wiring**

Needs a device build with css-interop 0.1.22. Run as the first step of plan
§4.5. Until then the plan assumes the fallback: the generator emits explicit
`*-dark` colours and the `palette-classes` codemod rewrites `dark:` pairs to
them.

## (d) Hindi/Tamil at OS font scale 2.0 — **deferred to app wiring**

Needs the fonts installed in a build. Run alongside (c), with screenshots in
`docs/visual-baseline/2026-12/`.

## (e) "Before" screenshots — **moved to the start of app wiring**

No emulator was running when Phase 0 closed. They are taken at the start of
§4.5 — still before the first visible global change (the typeface and canvas
switch). The Phase 0 colour-scale fix restores classes that were silently
dropped, so it is a bug fix, not a design change, and does not need a "before".
