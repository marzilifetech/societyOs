import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { Button, Text, useDesignSystem } from '@marzi/ui-native';

interface Props {
  message?: string;
  onRetry?: () => void;
  /**
   * The underlying failure, shown small beneath the friendly copy.
   *
   * Without this the screen said only "couldn't be loaded", which is
   * indistinguishable between "you're offline", "your session ended" and
   * "this endpoint is returning 500" — so neither the user nor whoever they
   * call for help can tell whether retrying could ever work.
   */
  detail?: string;
  /** Defaults to "Try again"; override when retrying is not the real action. */
  retryLabel?: string;
}

/**
 * A whole screen that did not load. Palette roles throughout, so it follows
 * Settings → Theme; the icon sits on the danger tone's surface.
 */
export function ErrorCard({ message, onRetry, detail, retryLabel }: Props) {
  const ds = useDesignSystem();
  const { danger } = ds.tones;
  const circle = ds.sizes.touchTargetLg + 8;
  return (
    <View
      testID="error-card"
      accessibilityLiveRegion="polite"
      style={[
        styles.fill,
        {
          backgroundColor: ds.colors.background,
          padding: ds.sizes.screenPadding,
          gap: ds.sizes.sectionGap,
        },
      ]}
    >
      <View
        style={[
          styles.icon,
          { width: circle, height: circle, borderRadius: circle / 2 },
          { backgroundColor: danger.surface },
        ]}
      >
        <Ionicons
          name="alert-circle-outline"
          size={ds.sizes.iconLg}
          color={danger.ink}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
      </View>
      <Text variant="title3" style={styles.centred}>
        {message ?? 'Something didn’t load. Please try again.'}
      </Text>
      {detail ? (
        <Text variant="caption" tone="muted" style={styles.centred}>
          {detail}
        </Text>
      ) : null}
      {onRetry ? (
        <Button onPress={onRetry} icon="refresh">
          {retryLabel ?? 'Try again'}
        </Button>
      ) : null}
      <Text variant="caption" tone="muted" style={styles.centred}>
        If the problem continues, please tell your supervisor.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  icon: { alignItems: 'center', justifyContent: 'center' },
  centred: { textAlign: 'center' },
});
