/**
 * React Navigation's theme, from the design system.
 *
 * Without one, every navigator draws its defaults: a #F2F2F2 grey behind any
 * screen that does not paint its own background, and iOS-blue tints. What
 * would make these fail: a slot left on React Navigation's default, or the
 * tint taken from `primary` — a fill too dim to read as text in dark mode
 * (`primary-ink` is the role for maroon as text).
 */
import { palette, paletteDark } from '@marzi/tokens/native';

import { navigationTheme } from '../navigation-theme';

const base = {
  dark: false,
  colors: {
    primary: 'rgb(0, 122, 255)',
    background: 'rgb(242, 242, 242)',
    card: 'rgb(255, 255, 255)',
    text: 'rgb(28, 28, 30)',
    border: 'rgb(216, 216, 216)',
    notification: 'rgb(255, 59, 48)',
  },
  fonts: { regular: { fontFamily: 'System', fontWeight: '400' as const } },
};

it('paints every slot from the palette and keeps the base fonts', () => {
  const theme = navigationTheme(base, palette, false);
  expect(theme).toEqual({
    dark: false,
    colors: {
      primary: palette['primary-ink'],
      background: palette.background,
      card: palette.card,
      text: palette.foreground,
      border: palette.border,
      notification: palette.destructive,
    },
    fonts: base.fonts,
  });
});

it('in dark mode, tints with the ink that reads on dark — not the fill', () => {
  const theme = navigationTheme(base, paletteDark, true);
  expect(theme.dark).toBe(true);
  expect(theme.colors.primary).toBe(paletteDark['primary-ink']);
  expect(theme.colors.primary).not.toBe(paletteDark.primary);
  expect(theme.colors.background).toBe(paletteDark.background);
});
