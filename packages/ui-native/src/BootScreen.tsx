import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { palette } from '@marzi/tokens/native';
import type { BootScreenProps } from '@marzi/ui-core';

import { Text } from './Text';
import { useDesignSystem } from './useTokens';

/** A launch shorter than this never shows a spinner — it would only flash. */
export const SPINNER_DELAY_MS = 1200;
/** Past this, say something, so a slow start never reads as a frozen app. */
export const REASSURE_DELAY_MS = 6000;

type Phase = 'logo' | 'spinner' | 'reassure';

/**
 * The in-app continuation of the native splash, while launch work (the
 * session, fonts, the first redirect) finishes.
 *
 * One continuous surface: the same colour as the native splash, with the
 * logo where the splash draws it — a colour jump at hand-over looks like a
 * reload. A spinner only if launch is slow, words if it is very slow.
 *
 * The background defaults to the brand primary from the LIGHT palette on
 * purpose: the native splash cannot follow dark mode, so this must not either.
 */
export function BootScreen({
  background = palette.primary,
  logo,
  onShown,
  testID = 'boot-screen',
}: BootScreenProps) {
  const ds = useDesignSystem();
  const [phase, setPhase] = useState<Phase>('logo');
  const shown = useRef(onShown);

  useEffect(() => {
    shown.current?.();
    const spinner = setTimeout(() => setPhase('spinner'), SPINNER_DELAY_MS);
    const reassure = setTimeout(() => setPhase('reassure'), REASSURE_DELAY_MS);
    return () => {
      clearTimeout(spinner);
      clearTimeout(reassure);
    };
  }, []);

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading, please wait"
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: background,
      }}
    >
      {logo}
      {phase !== 'logo' ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: ds.sizes.screenPadding,
            right: ds.sizes.screenPadding,
            top: '64%',
            alignItems: 'center',
            gap: ds.sizes.sectionGap,
          }}
        >
          <ActivityIndicator
            size="large"
            color={palette['primary-foreground']}
            testID="boot-spinner"
          />
          {phase === 'reassure' ? (
            <Text
              variant="body"
              style={{ color: palette['primary-foreground'], textAlign: 'center' }}
            >
              Please wait, still loading…
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
