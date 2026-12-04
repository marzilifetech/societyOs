/**
 * The design system for the whole staff app, mounted once in app/_layout.tsx.
 *
 * What would make these fail: Settings → Theme (dark, for night duty) not
 * reaching the design system's components; an Indic language keeping
 * Bricolage, which has no Devanagari/Kannada/Tamil/Telugu glyphs (the
 * fallback glyphs then clip tall matras); the brand face switched on before
 * its files have loaded.
 */
import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { palettes } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

const mockScheme = { colorScheme: 'light' as 'light' | 'dark' };
jest.mock('nativewind', () => ({ useColorScheme: () => mockScheme }));

const mockI18n = { language: 'en' };
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: mockI18n }),
}));

import { DesignSystemRoot } from '../src/components/DesignSystemRoot';

const styleOf = () => StyleSheet.flatten(screen.getByText('Hello').props.style);
const ui = (fontsReady = true) => (
  <DesignSystemRoot fontsReady={fontsReady}>
    <Text variant="body">Hello</Text>
  </DesignSystemRoot>
);

beforeEach(() => {
  mockScheme.colorScheme = 'light';
  mockI18n.language = 'en';
});

it('follows Settings → Theme', () => {
  mockScheme.colorScheme = 'dark';
  render(ui());
  expect(styleOf().color).toBe(palettes.dark.foreground);
});

it('keeps the system face, with taller lines, for Hindi', () => {
  render(ui());
  expect(styleOf().fontFamily).toBe('BricolageGrotesque_400Regular');
  const latin = styleOf().lineHeight as number;
  screen.unmount();

  mockI18n.language = 'hi';
  render(ui());
  expect(styleOf().fontFamily).toBeUndefined();
  expect(styleOf().lineHeight).toBeGreaterThan(latin);
});

it('uses the brand face only once the fonts have loaded', () => {
  render(ui(false));
  expect(styleOf().fontFamily).toBeUndefined();
});
