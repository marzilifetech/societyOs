import { StyleSheet, View, type ViewStyle } from 'react-native';

import { motionPresets, radiusRoles, shadows } from '@marzi/tokens/native';
import type { CardProps } from '@marzi/ui-core';

import { Tappable } from './Tappable';
import { useDesignSystem } from './useTokens';

/**
 * The website's card: white, rounded-2xl, a faint maroon border and a soft
 * shadow. `flat` drops the shadow; `tinted` takes a status tone's surface.
 * A pressable card becomes a button and needs a name when its text does not
 * say what it does.
 */
export function Card({
  children,
  padding = 'md',
  variant = 'elevated',
  tint = 'neutral',
  onPress,
  accessibilityLabel,
  testID,
}: CardProps) {
  const ds = useDesignSystem();
  const pad = { none: 0, sm: 12, md: ds.sizes.cardPadding, lg: ds.sizes.cardPaddingLg }[padding];
  const tinted = variant === 'tinted' ? ds.tones[tint] : null;

  const style: ViewStyle = {
    padding: pad,
    borderRadius: radiusRoles.card,
    borderWidth: 1,
    backgroundColor: tinted ? tinted.surface : ds.colors.card,
    borderColor: tinted ? tinted.border : ds.colors['card-border'],
    ...(variant === 'elevated' ? shadows.card : null),
  };

  if (!onPress) {
    return (
      <View testID={testID} style={style}>
        {children}
      </View>
    );
  }
  return (
    <Tappable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={style}
      pressedStyle={[variant === 'elevated' ? shadows.cardRaised : null, styles.pressed]}
    >
      {children}
    </Tappable>
  );
}

const styles = StyleSheet.create({
  pressed: { transform: [{ scale: motionPresets.pressScale }] },
});
