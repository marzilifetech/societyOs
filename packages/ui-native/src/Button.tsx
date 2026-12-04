import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View, type ViewStyle } from 'react-native';

import { motionPresets, radiusRoles, shadows } from '@marzi/tokens/native';
import type { ButtonProps as ContractButtonProps, Tone } from '@marzi/ui-core';

import { Tappable } from './Tappable';
import { Text } from './Text';
import { useDesignSystem, type DesignSystem } from './useTokens';

export type ButtonProps = ContractButtonProps & {
  /** Stretch to the width of the container. */
  fullWidth?: boolean;
  /** An Ionicons glyph beside the label. */
  icon?: ComponentProps<typeof Ionicons>['name'];
  iconPosition?: 'leading' | 'trailing';
};

type ToneStyle = { bg: string; fg: string; border: string; raised: boolean };

function toneStyle(ds: DesignSystem, tone: Tone): ToneStyle {
  const c = ds.colors;
  switch (tone) {
    case 'secondary':
      return { bg: c.secondary, fg: c['secondary-foreground'], border: c.secondary, raised: false };
    case 'outline':
      return { bg: 'transparent', fg: c['primary-ink'], border: c['primary-ink'], raised: false };
    case 'inverse':
      // The website's ivory pill with a maroon label, for maroon bands.
      return { bg: c.background, fg: c['primary-ink'], border: c.background, raised: true };
    case 'platform':
      return { bg: c.platform, fg: c['platform-foreground'], border: c.platform, raised: false };
    case 'destructive':
      return {
        bg: c.destructive,
        fg: c['destructive-foreground'],
        border: c.destructive,
        raised: true,
      };
    case 'ghost':
      return { bg: 'transparent', fg: c['primary-ink'], border: 'transparent', raised: false };
    default:
      return { bg: c.primary, fg: c['primary-foreground'], border: c.primary, raised: true };
  }
}

/**
 * The one button: a bold pill, as on the website. Every size keeps the touch
 * target (48, or 56 in senior mode) — size changes padding and type, never the
 * tappable height. While loading it is busy, disabled and says so.
 */
export function Button({
  children,
  onPress,
  tone = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  fullWidth = false,
  icon,
  iconPosition = 'leading',
  accessibilityLabel,
  testID,
}: ButtonProps) {
  const ds = useDesignSystem();
  const t = toneStyle(ds, tone);
  const inactive = disabled || loading;
  const minHeight = size === 'lg' ? ds.sizes.touchTargetLg : ds.sizes.touchTarget;
  const paddingHorizontal = size === 'sm' ? ds.sizes.cardPadding : ds.sizes.cardPaddingLg;
  const label = typeof children === 'string' ? children : undefined;
  const glyph: ReactNode = icon ? (
    <Ionicons name={icon} size={ds.sizes.iconSm} color={t.fg} accessibilityElementsHidden />
  ) : null;

  const base: ViewStyle = {
    minHeight,
    paddingHorizontal,
    backgroundColor: t.bg,
    borderColor: t.border,
    borderWidth: tone === 'outline' ? 2 : 0,
    borderRadius: radiusRoles.pill,
    opacity: disabled && !loading ? 0.4 : 1,
    ...(t.raised && !inactive ? shadows.cta : null),
    ...(fullWidth ? { alignSelf: 'stretch' as const } : null),
  };

  return (
    <Tappable
      testID={testID}
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={[styles.button, base]}
      pressedStyle={styles.pressed}
    >
      {loading ? (
        <ActivityIndicator color={t.fg} />
      ) : (
        <View style={styles.row}>
          {iconPosition === 'leading' && glyph}
          {typeof children === 'string' ? (
            <Text
              variant="label"
              style={{ color: t.fg, fontSize: size === 'sm' ? ds.sizes.fontSm : undefined }}
            >
              {children}
            </Text>
          ) : (
            children
          )}
          {iconPosition === 'trailing' && glyph}
        </View>
      )}
    </Tappable>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pressed: { opacity: 0.9, transform: [{ scale: motionPresets.pressScale }] },
});
