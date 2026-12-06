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
  // `inverse` sits on a maroon band: the website's ivory circle, maroon glyph.
  const inverse = tone === 'inverse';
  let color: string = ds.colors.foreground;
  let fill: string = NO_FILL;
  let pressedFill: string = ds.colors.muted;
  if (filled) {
    color = ds.colors['primary-foreground'];
    fill = ds.colors.primary;
    pressedFill = ds.colors.primary;
  } else if (inverse) {
    color = ds.colors['primary-ink'];
    fill = ds.colors.background;
    pressedFill = ds.colors.band;
  }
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
          backgroundColor: fill,
          opacity: disabled ? 0.4 : 1,
        },
      ]}
      pressedStyle={[styles.pressed, { backgroundColor: pressedFill }]}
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
