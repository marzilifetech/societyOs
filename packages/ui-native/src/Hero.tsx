import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { brandGradient, radiusRoles, ramps } from '@marzi/tokens/native';
import type { HeroProps } from '@marzi/ui-core';

import { IconButton } from './IconButton';
import { Text } from './Text';
import { useDesignSystem } from './useTokens';

/** Space a sheet below may overlap into the hero, so the two read as one card. */
export const HERO_OVERLAP = 2;

/**
 * The top of a journey screen: the brand gradient (or solid maroon, or a
 * cream band), an optional back button and "Step 2 of 3", an icon chip, one
 * instruction as the heading, and a subtitle. `compact` keeps only the
 * instruction, for when the keyboard takes the room. Generalised from the
 * resident sign-in hero.
 */
export function Hero({
  title,
  subtitle,
  icon,
  step,
  onBack,
  compact = false,
  surface = 'gradient',
  testID,
}: HeroProps) {
  const ds = useDesignSystem();
  const insets = useSafeAreaInsets();
  const onMaroon = surface !== 'band';
  const fg = onMaroon ? ds.colors['primary-foreground'] : ds.colors.foreground;
  const sub = onMaroon ? ramps.primary['100'] : ds.colors['muted-foreground'];
  const chip = onMaroon ? ramps.primary['600'] : ds.colors.card;

  return (
    <View
      testID={testID}
      style={{
        overflow: 'hidden',
        paddingTop: insets.top + ds.sizes.sectionGap,
        paddingBottom: ds.sizes.sectionGap * (HERO_OVERLAP + (compact ? 0.5 : 1)),
        paddingHorizontal: ds.sizes.screenPadding,
        borderBottomLeftRadius: radiusRoles.panel,
        borderBottomRightRadius: radiusRoles.panel,
        backgroundColor: surface === 'band' ? ds.colors.band : ds.colors.primary,
      }}
    >
      {surface === 'gradient' ? (
        <View
          testID={testID ? `${testID}-gradient` : undefined}
          style={StyleSheet.absoluteFillObject}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="hero" x1="0" y1="0" x2="1" y2="1">
                {brandGradient.map((c, i) => (
                  <Stop key={c} offset={i / (brandGradient.length - 1)} stopColor={c} />
                ))}
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#hero)" />
          </Svg>
        </View>
      ) : null}

      {onBack || step ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: ds.sizes.sectionGap,
          }}
        >
          {onBack ? (
            <View
              style={{
                borderRadius: radiusRoles.pill,
                backgroundColor: onMaroon ? ds.colors['primary-foreground'] : ds.colors.card,
              }}
            >
              <IconButton icon="chevron-back" accessibilityLabel="Go back" onPress={onBack} />
            </View>
          ) : (
            <View />
          )}
          {step ? (
            <View
              accessible
              accessibilityLabel={`Step ${step.current} of ${step.total}`}
              style={{
                borderRadius: radiusRoles.pill,
                paddingHorizontal: 12,
                paddingVertical: 6,
                backgroundColor: chip,
              }}
            >
              <Text variant="caption" weight={700} style={{ color: fg }}>
                Step {step.current} of {step.total}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      {icon && !compact ? (
        <View
          style={{
            width: ds.sizes.touchTarget,
            height: ds.sizes.touchTarget,
            borderRadius: radiusRoles.card,
            backgroundColor: chip,
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: ds.sizes.sectionGap,
          }}
        >
          <Ionicons
            name={icon as ComponentProps<typeof Ionicons>['name']}
            size={ds.sizes.iconLg}
            color={onMaroon ? fg : ds.colors['primary-ink']}
          />
        </View>
      ) : null}

      <Text variant="title1" accessibilityRole="header" style={{ color: fg }}>
        {title}
      </Text>
      {subtitle && !compact ? (
        <Text variant="body" style={{ color: sub, marginTop: 6 }}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}
