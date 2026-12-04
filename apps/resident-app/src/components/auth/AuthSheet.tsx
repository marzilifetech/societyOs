import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { palette } from '@marzi/tokens/native';

import { useTheme } from '@/hooks/useTheme';

import { HERO_OVERLAP_MULTIPLIER } from './AuthHero';

/**
 * The white card that holds a sign-in form. It rises into the hero's rounded
 * base (like the search field on "Find your society"), so the instruction above
 * and the field it is about are read together.
 */
export function AuthSheet({ children }: { children: ReactNode }) {
  const t = useTheme();
  return (
    <View
      style={[
        styles.sheet,
        {
          marginTop: -t.sectionGap * HERO_OVERLAP_MULTIPLIER,
          marginHorizontal: t.screenPadding,
          padding: t.cardPaddingLg,
          borderRadius: t.radiusXl,
          backgroundColor: palette.background,
          borderColor: palette['card-border'],
          shadowColor: palette.foreground,
        },
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    borderWidth: StyleSheet.hairlineWidth,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
});
