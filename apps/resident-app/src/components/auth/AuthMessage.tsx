import { Ionicons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { tones } from '@marzi/tokens/native';

import { ThemedText } from '@/components/ui';
import { useTheme } from '@/hooks/useTheme';

type MessageTone = 'danger' | 'success' | 'info';

const ICONS = {
  danger: 'alert-circle',
  success: 'checkmark-circle',
  info: 'information-circle',
} as const;

/**
 * One line of feedback under a sign-in field: what went wrong and what to do,
 * or that a new code is on its way.
 *
 * Shown with an icon as well as a colour (state is never colour alone), and
 * read out by a screen reader when it appears, since a resident who cannot see
 * the red boxes would otherwise never learn the code was wrong.
 */
export function AuthMessage({
  tone,
  children,
  testID,
}: {
  tone: MessageTone;
  children: string;
  testID?: string;
}) {
  const t = useTheme();
  const colours = tones[tone];

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(children);
  }, [children]);

  return (
    <View
      testID={testID}
      accessibilityLiveRegion={tone === 'danger' ? 'assertive' : 'polite'}
      style={[
        styles.row,
        {
          gap: 8,
          marginTop: t.sectionGap - 4,
          padding: t.cardPadding - 4,
          borderRadius: t.radiusMd,
          backgroundColor: colours.surface,
          borderColor: colours.border,
        },
      ]}
    >
      <Ionicons name={ICONS[tone]} size={t.iconSm + 2} color={colours.ink} style={styles.icon} />
      <ThemedText variant="body" color={colours.ink} style={styles.text}>
        {children}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', borderWidth: 1 },
  icon: { marginTop: 2 },
  text: { flex: 1 },
});
