/**
 * React Navigation's theme from the design system, for each app's root
 * `<ThemeProvider value={navigationTheme(DefaultTheme, palette, false)}>`.
 *
 * Without it every navigator draws React Navigation's defaults — a #F2F2F2
 * grey behind any screen that does not paint its own background, iOS-blue
 * tints. The tint is `primary-ink`, not `primary`: maroon as text, which
 * stays readable in dark mode where the fill does not.
 *
 * Structural types, so this file needs no React Navigation import: the app
 * passes its own `DefaultTheme`/`DarkTheme` as `base` and keeps its fonts.
 */

type NavigationColors = {
  primary: string;
  background: string;
  card: string;
  text: string;
  border: string;
  notification: string;
};

type NavigationThemeLike = { dark: boolean; colors: NavigationColors };

type PaletteRoles = {
  'primary-ink': string;
  background: string;
  card: string;
  foreground: string;
  border: string;
  destructive: string;
};

export function navigationTheme<T extends NavigationThemeLike>(
  base: T,
  palette: PaletteRoles,
  dark: boolean,
): T {
  return {
    ...base,
    dark,
    colors: {
      ...base.colors,
      primary: palette['primary-ink'],
      background: palette.background,
      card: palette.card,
      text: palette.foreground,
      border: palette.border,
      notification: palette.destructive,
    },
  };
}
