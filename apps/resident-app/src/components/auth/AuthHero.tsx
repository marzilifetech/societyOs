import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { brandGradient } from '@marzi/tokens';
import { palette, ramps } from '@marzi/tokens/native';

import { ThemedText } from '@/components/ui';
import { Tappable } from '@/components/ui/Tappable';
import { useTheme } from '@/hooks/useTheme';

type IoniconName = keyof typeof Ionicons.glyphMap;

export type AuthHeroProps = {
  /** One clear instruction: "Find your society", "Enter your phone number"… */
  title: string;
  subtitle?: ReactNode;
  icon: IoniconName;
  /** Where this screen sits in sign-in, e.g. { current: 2, total: 3 }. */
  step?: { current: number; total: number };
  /** Shows a back button when set. */
  onBack?: () => void;
  /**
   * While the keyboard is open there is no room for everything above it, so
   * the icon and subtitle step aside and only the instruction stays.
   */
  compact?: boolean;
};

/** Space the sheet below overlaps into the hero, so the two read as one card. */
export const HERO_OVERLAP_MULTIPLIER = 2;

/**
 * The maroon top of every sign-in screen: the same brand gradient on "Find
 * your society", "Enter your phone number" and "Verify your number", so the
 * three read as one journey with a single instruction on each.
 *
 * Colours on the gradient come from the primary ramp rather than translucent
 * white: `primary-100` text on `#67003D` is about 11:1, comfortably over AA for
 * a reader with reduced contrast sensitivity.
 */
export function AuthHero({ title, subtitle, icon, step, onBack, compact = false }: AuthHeroProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const onHero = palette['primary-foreground'];

  return (
    <LinearGradient
      colors={[...brandGradient]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[
        styles.hero,
        {
          paddingTop: insets.top + t.sectionGap,
          paddingBottom: t.sectionGap * (HERO_OVERLAP_MULTIPLIER + (compact ? 0.5 : 1)),
          paddingHorizontal: t.screenPadding,
          borderBottomLeftRadius: t.radiusXl,
          borderBottomRightRadius: t.radiusXl,
        },
      ]}
    >
      {onBack || step ? (
        <View style={[styles.topRow, { marginBottom: t.sectionGap }]}>
          {onBack ? (
            <Tappable
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              hitSlop={8}
              style={[
                styles.round,
                { width: t.touchTarget, height: t.touchTarget, backgroundColor: onHero },
              ]}
              pressedStyle={styles.pressed}
            >
              <Ionicons name="chevron-back" size={t.iconMd} color={palette.primary} />
            </Tappable>
          ) : (
            <View />
          )}
          {step ? (
            <View
              accessible
              accessibilityLabel={`Step ${step.current} of ${step.total}`}
              style={[
                styles.stepPill,
                {
                  backgroundColor: ramps.primary['600'],
                  paddingHorizontal: t.cardPadding - 4,
                  paddingVertical: 6,
                },
              ]}
            >
              <ThemedText variant="caption" weight="bold" color={onHero}>
                Step {step.current} of {step.total}
              </ThemedText>
            </View>
          ) : null}
        </View>
      ) : null}

      {compact ? null : (
        <View
          style={[
            styles.iconChip,
            {
              width: t.touchTarget,
              height: t.touchTarget,
              borderRadius: t.radiusLg,
              backgroundColor: ramps.primary['600'],
              marginBottom: t.sectionGap,
            },
          ]}
        >
          <Ionicons name={icon} size={t.iconLg} color={onHero} />
        </View>
      )}

      <ThemedText variant="heading" accessibilityRole="header" color={onHero}>
        {title}
      </ThemedText>
      {subtitle && !compact ? (
        typeof subtitle === 'string' ? (
          <ThemedText variant="body" color={ramps.primary['100']} style={{ marginTop: 6 }}>
            {subtitle}
          </ThemedText>
        ) : (
          <View style={{ marginTop: 6 }}>{subtitle}</View>
        )
      ) : null}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  hero: { overflow: 'hidden' },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  round: { borderRadius: 9999, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.85 },
  stepPill: { borderRadius: 9999 },
  iconChip: { alignItems: 'center', justifyContent: 'center' },
});
