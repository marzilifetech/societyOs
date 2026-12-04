import type { ReactNode } from 'react';

import { TokensProvider } from '@marzi/ui-native';

import { useAccessibilityStore } from '../store/accessibility.store';

/**
 * The design system for the whole app — mounted once, in app/_layout.tsx.
 *
 * - Senior mode swaps the size scale at runtime (the accessibility store), so
 *   every @marzi/ui-native component grows with it.
 * - `fontsReady`: the brand face (Bricolage, BRAND_FONTS) is used only once its
 *   files have loaded; until then text keeps the system face at its real weight.
 *
 * The resident app is light-only, so the scheme stays light.
 */
export function DesignSystemRoot({
  fontsReady,
  children,
}: {
  fontsReady: boolean;
  children: ReactNode;
}) {
  const senior = useAccessibilityStore((s) => s.seniorMode);
  return (
    <TokensProvider scale={senior ? 'senior' : 'default'} fontsReady={fontsReady}>
      {children}
    </TokensProvider>
  );
}
