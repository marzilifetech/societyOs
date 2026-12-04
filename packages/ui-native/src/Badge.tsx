import { View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import type { BadgeProps, StatusChipProps } from '@marzi/ui-core';

import { Text } from './Text';
import { useDesignSystem } from './useTokens';

/** A small pill label. `onMedia`: the website's solid maroon pill over a photo. */
export function Badge({ children, tone = 'primary', onMedia = false, testID }: BadgeProps) {
  const ds = useDesignSystem();
  const solid = onMedia || tone === 'primary';
  const t = tone === 'primary' ? null : ds.tones[tone];
  return (
    <View
      testID={testID}
      style={{
        alignSelf: 'flex-start',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: radiusRoles.badge,
        backgroundColor: solid ? ds.colors.primary : (t?.surface ?? ds.colors.muted),
      }}
    >
      <Text
        variant="overline"
        style={{
          color: solid ? ds.colors['primary-foreground'] : (t?.ink ?? ds.colors.foreground),
        }}
      >
        {children}
      </Text>
    </View>
  );
}

/**
 * A status, in its tone AND in words (resolve both with ui-core's
 * statusToTone / statusLabel). Colour alone is never the message.
 */
export function StatusChip({ children, tone, testID }: StatusChipProps) {
  const ds = useDesignSystem();
  const t = ds.tones[tone];
  return (
    <View
      testID={testID}
      style={{
        alignSelf: 'flex-start',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: radiusRoles.badge,
        borderWidth: 1,
        backgroundColor: t.surface,
        borderColor: t.border,
      }}
    >
      <Text variant="caption" weight={600} style={{ color: t.ink }}>
        {children}
      </Text>
    </View>
  );
}
