import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import type { ListRowProps } from '@marzi/ui-core';

import { Tappable } from './Tappable';
import { Text } from './Text';
import { useDesignSystem } from './useTokens';

/**
 * A list row: leading slot, title / subtitle, then a meta value, a chevron or
 * any node. Pressable rows are buttons named by their visible text and never
 * shorter than the list-row height (56, or 64 in senior mode).
 */
export function ListRow({
  title,
  subtitle,
  meta,
  leading,
  trailing,
  onPress,
  disabled = false,
  testID,
}: ListRowProps) {
  const ds = useDesignSystem();
  const content = (
    <>
      {leading ? <View>{leading}</View> : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyStrong" numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="caption" tone="muted" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {meta ? (
        <Text variant="body" tone="muted">
          {meta}
        </Text>
      ) : null}
      {trailing === 'chevron' ? (
        <Ionicons
          name="chevron-forward"
          size={ds.sizes.iconSm}
          color={ds.colors['muted-foreground']}
        />
      ) : (
        (trailing ?? null)
      )}
    </>
  );
  const style = {
    minHeight: ds.sizes.listRowMinHeight,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: ds.sizes.cardPadding,
    paddingHorizontal: ds.sizes.cardPadding,
    paddingVertical: 8,
    opacity: disabled ? 0.4 : 1,
  };
  if (!onPress) {
    return (
      <View testID={testID} style={style}>
        {content}
      </View>
    );
  }
  return (
    <Tappable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={[title, subtitle].filter(Boolean).join(', ')}
      accessibilityState={{ disabled }}
      style={style}
      pressedStyle={{ backgroundColor: ds.colors.muted }}
    >
      {content}
    </Tappable>
  );
}
