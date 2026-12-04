/**
 * compat.ts does not move until the apps are migrated.
 *
 * It is the bridge the apps read today (resident `useTheme()`, staff's
 * `colors`). v2 changed the semantic canvas to ivory; compat reading
 * `light.background` would have repainted every resident screen at once,
 * before any screen was migrated or reviewed. This snapshot is the guard: a
 * change here is a visible change in both apps, and needs the snapshot
 * protocol (an `accept visual change` commit), not a silent update.
 */

import { colors, defaultTokens, fontSize, seniorTokens, tailwindFontFamily } from './compat';

it('keeps the values the apps read today', () => {
  expect({ defaultTokens, seniorTokens, colors, tailwindFontFamily, fontSize }).toMatchSnapshot();
});

it('keeps the pre-v2 white canvas and black ink', () => {
  expect(defaultTokens.bgPrimary).toBe('#FFFFFF');
  expect(defaultTokens.textPrimary).toBe('#000000');
  expect(colors.white).toBe('#FFFFFF');
});
