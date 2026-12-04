/**
 * compat.ts is the bridge the resident app's `useTheme()` (56 call sites)
 * reads. Since the DS v2 colour switch it reads the v2 palette — ivory canvas,
 * white cards, warm ink; senior mode from `lightSenior`, which raises the
 * secondary text and the borders — so unmigrated screens wear the new look.
 *
 * The snapshot is the guard on everything else in the bridge: a change there
 * is a visible change, and needs the snapshot protocol (an `accept visual
 * change` commit), not a silent update.
 */

import { colors, defaultTokens, fontSize, seniorTokens, tailwindFontFamily } from './compat';
import { light, lightSenior } from './semantic';

it('keeps the values the apps read today', () => {
  expect({ defaultTokens, seniorTokens, colors, tailwindFontFamily, fontSize }).toMatchSnapshot();
});

it('reads the v2 palette: ivory canvas, white cards, warm ink', () => {
  expect(defaultTokens.bgPrimary).toBe(light.background);
  expect(defaultTokens.bgCard).toBe(light.card);
  expect(defaultTokens.textPrimary).toBe(light.foreground);
  expect(defaultTokens.textSecondary).toBe(light['muted-foreground']);
  expect(defaultTokens.borderDefault).toBe(light.border);
  expect(defaultTokens.accentPrimary).toBe(light.primary);
});

// Secondary text was 45–70% black: 45% failed WCAG AA on white (3.4:1), and
// this audience is the one that needs the contrast. Both read the palette's
// muted-foreground now (6.9:1 on ivory), which senior mode darkens further.
it('keeps every text colour readable, and senior mode stronger', () => {
  expect(defaultTokens.textMuted).toBe(light['muted-foreground']);
  expect(seniorTokens.textSecondary).toBe(lightSenior['muted-foreground']);
  expect(seniorTokens.borderDefault).toBe(lightSenior.border);
});
