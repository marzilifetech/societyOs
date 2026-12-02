import { createContext, useContext, type ReactNode } from 'react';

import { defaultTokens, seniorTokens, type TokenScale } from '@marzi/tokens/native';

/**
 * The runtime token scale.
 *
 * This is the hook that makes @marzi/ui-native StyleSheet-based rather than
 * NativeWind-based. resident-app lets the user turn on senior mode at any time
 * — `useTheme()` reads `useAccessibilityStore(s => s.seniorMode)` and returns a
 * larger font scale, larger touch targets and higher contrast. NativeWind
 * compiles class names statically, so a component sized by class name freezes
 * at the default scale and silently stops honouring that setting.
 *
 * Unwired, this returns `defaultTokens` — identical to the sizes the components
 * had as class names, so adopting a component changes nothing. An app opts in
 * by wrapping its tree:
 *
 *   <TokensProvider scale={seniorMode ? 'senior' : 'default'}>
 *
 * which is the moment its components start growing with the setting. That is a
 * deliberate second step: it is a real visual change in senior mode, so it
 * wants a human looking at it rather than arriving inside a refactor.
 */
const TokensContext = createContext<TokenScale>(defaultTokens);

export type TokenScaleName = 'default' | 'senior';

export function TokensProvider({
  scale = 'default',
  children,
}: {
  scale?: TokenScaleName;
  children: ReactNode;
}) {
  return (
    <TokensContext.Provider value={scale === 'senior' ? seniorTokens : defaultTokens}>
      {children}
    </TokensContext.Provider>
  );
}

/** The active scale. Defaults to `defaultTokens` with no provider above. */
export function useTokens(): TokenScale {
  return useContext(TokensContext);
}

export type { TokenScale };
