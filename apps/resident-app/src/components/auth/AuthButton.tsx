import { ActivityIndicator, StyleSheet } from 'react-native';

import { palette } from '@marzi/tokens/native';

import { ThemedText } from '@/components/ui';
import { Tappable } from '@/components/ui/Tappable';
import { useTheme } from '@/hooks/useTheme';

export type AuthButtonProps = {
  children: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
};

/**
 * The one primary action on a sign-in screen: a maroon pill, as the design
 * system's `primary` tone and the Marzi app's "Get OTP" both are. Tall
 * (`touchTargetLg`: 56, 64 in senior mode) because it is the thing every
 * resident has to hit.
 */
export function AuthButton({
  children,
  onPress,
  loading = false,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: AuthButtonProps) {
  const t = useTheme();
  const inactive = disabled || loading;
  return (
    // Tappable, not Pressable with a style function: NativeWind's interop drops
    // the function form, which left this button with no background — white
    // text on a white card, so "Get OTP" was invisible.
    <Tappable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? children}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      testID={testID}
      style={[
        styles.button,
        {
          minHeight: t.touchTargetLg,
          paddingHorizontal: t.cardPaddingLg,
          backgroundColor: palette.primary,
          // Disabled reads as "not yet", not as a different button.
          opacity: disabled && !loading ? 0.4 : 1,
        },
      ]}
      pressedStyle={styles.pressed}
    >
      {loading ? (
        <ActivityIndicator color={palette['primary-foreground']} />
      ) : (
        <ThemedText
          weight="bold"
          color={palette['primary-foreground']}
          style={{ fontSize: t.fontLg }}
        >
          {children}
        </ThemedText>
      )}
    </Tappable>
  );
}

const styles = StyleSheet.create({
  button: { borderRadius: 9999, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.88 },
});
