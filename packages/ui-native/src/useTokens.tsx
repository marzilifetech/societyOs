import { createContext, useContext, useMemo, type ReactNode } from 'react';

import {
  defaultTokens,
  palettes,
  seniorTokens,
  tones,
  tonesDarkResolved,
  type TokenScale,
} from '@marzi/tokens/native';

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
export type TokenScaleName = 'default' | 'senior';
export type SchemeName = 'light' | 'dark';
export type ScriptName = 'latin' | 'indic';

type Palette = (typeof palettes)['light'];

/** Everything a component needs to draw itself, resolved for the current reader. */
export type DesignSystem = {
  scale: TokenScaleName;
  scheme: SchemeName;
  /** `indic` for hi/mr/kn/ta/te: Bricolage has no glyphs, so text uses the system face. */
  script: ScriptName;
  /** Until the Bricolage files are loaded, text keeps the system face (and real weights). */
  fontsReady: boolean;
  /** Sizes, touch targets and spacing for the scale. */
  sizes: TokenScale;
  /** Semantic colours for scheme × scale. */
  colors: Palette;
  tones: typeof tones;
};

const INDIC = new Set(['hi', 'mr', 'kn', 'ta', 'te']);

function resolve(
  scale: TokenScaleName,
  scheme: SchemeName,
  language: string | undefined,
  fontsReady: boolean,
): DesignSystem {
  const senior = scale === 'senior';
  const key = `${scheme}${senior ? 'Senior' : ''}` as keyof typeof palettes;
  return {
    scale,
    scheme,
    script: language && INDIC.has(language.slice(0, 2)) ? 'indic' : 'latin',
    fontsReady,
    sizes: senior ? seniorTokens : defaultTokens,
    colors: palettes[key] as Palette,
    tones: scheme === 'dark' ? (tonesDarkResolved as typeof tones) : tones,
  };
}

const DesignSystemContext = createContext<DesignSystem>(
  resolve('default', 'light', undefined, false),
);

/**
 * Wrap an app once, at the root:
 *
 *   <TokensProvider scale={seniorMode ? 'senior' : 'default'} scheme={scheme}
 *                   language={i18n.language} fontsReady={fontsLoaded}>
 *
 * Without it, components render at the default scale, light scheme, system
 * face — exactly as before the design system, so adopting a component changes
 * nothing until the app opts in.
 */
export function TokensProvider({
  scale = 'default',
  scheme = 'light',
  language,
  fontsReady = false,
  children,
}: {
  scale?: TokenScaleName;
  scheme?: SchemeName;
  /** The UI language; Indic languages switch text to the system face. */
  language?: string;
  fontsReady?: boolean;
  children: ReactNode;
}) {
  const value = useMemo(
    () => resolve(scale, scheme, language, fontsReady),
    [scale, scheme, language, fontsReady],
  );
  return <DesignSystemContext.Provider value={value}>{children}</DesignSystemContext.Provider>;
}

/** Scale, scheme, script, font readiness, sizes and colours for the current reader. */
export function useDesignSystem(): DesignSystem {
  return useContext(DesignSystemContext);
}

/** The active size scale. Defaults to `defaultTokens` with no provider above. */
export function useTokens(): TokenScale {
  return useContext(DesignSystemContext).sizes;
}

export type { TokenScale };
