import { useColorScheme } from 'nativewind';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { TokensProvider } from '@marzi/ui-native';

import i18nInstance from '../lib/i18n';

/**
 * The design system for the whole app — mounted once, in app/_layout.tsx,
 * inside I18nextProvider.
 *
 * - The scheme follows Settings → Theme (dark is for night duty), which
 *   RootShell already hands to NativeWind.
 * - The language picks the face: the five Indic languages staff ship keep the
 *   system face, with taller lines, because Bricolage has no glyphs for them.
 * - `fontsReady`: the brand face (BRAND_FONTS) only once its files have loaded.
 *
 * Staff has no senior mode in this release, so the scale stays default.
 */
export function DesignSystemRoot({
  fontsReady,
  children,
}: {
  fontsReady: boolean;
  children: ReactNode;
}) {
  const { colorScheme } = useColorScheme();
  const { i18n } = useTranslation(undefined, { i18n: i18nInstance });
  return (
    <TokensProvider
      scheme={colorScheme === 'dark' ? 'dark' : 'light'}
      language={i18n.language}
      fontsReady={fontsReady}
    >
      {children}
    </TokensProvider>
  );
}
