import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { StyleSheet } from 'react-native';

import { motionPresets, radiusRoles } from '@marzi/tokens/native';
import type { IconButtonProps } from '@marzi/ui-core';

import { Tappable } from './Tappable';
import { useDesignSystem } from './useTokens';

/** No fill: the glyph sits on whatever surface is behind it. */
const NO_FILL = 'transparent';

/**
 * An icon-only button. The accessible name is required by the contract: an
 * icon alone says nothing to a screen reader. The tappable area is the touch
 * target even when the glyph is small.
 */
export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  tone = 'ghost',
  size = 'md',
  disabled = false,
  testID,
}: IconButtonProps) {
  const ds = useDesignSystem();
  const target = size === 'lg' ? ds.sizes.touchTargetLg : ds.sizes.touchTarget;
  const filled = tone === 'primary';
  const color = filled ? ds.colors['primary-foreground'] : ds.colors.foreground;
  return (
    <Tappable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      hitSlop={8}
      style={[
        styles.base,
        {
          minWidth: target,
          minHeight: target,
          borderRadius: radiusRoles.pill,
          backgroundColor: filled ? ds.colors.primary : NO_FILL,
          opacity: disabled ? 0.4 : 1,
        },
      ]}
      pressedStyle={[
        styles.pressed,
        { backgroundColor: filled ? ds.colors.primary : ds.colors.muted },
      ]}
    >
      <Ionicons
        name={icon as ComponentProps<typeof Ionicons>['name']}
        size={size === 'sm' ? ds.sizes.iconSm : ds.sizes.iconMd}
        color={color}
      />
    </Tappable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ scale: motionPresets.pressScale }] },
});
