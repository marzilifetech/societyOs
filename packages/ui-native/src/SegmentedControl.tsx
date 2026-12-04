import { View } from 'react-native';

import { radiusRoles, shadows } from '@marzi/tokens/native';
import type { SegmentedControlProps } from '@marzi/ui-core';

import { Tappable } from './Tappable';
import { Text } from './Text';
import { useDesignSystem } from './useTokens';

/**
 * The website's segmented control: a white pill track with a hairline border;
 * the selected option is a maroon pill. A tab list for screen readers, each
 * option at least the touch target tall.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
  testID,
}: SegmentedControlProps<T>) {
  const ds = useDesignSystem();
  return (
    <View
      testID={testID}
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={{
        flexDirection: 'row',
        padding: 4,
        borderRadius: radiusRoles.pill,
        borderWidth: 1,
        borderColor: ds.colors['card-border'],
        backgroundColor: ds.colors.card,
        ...shadows.card,
      }}
    >
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Tappable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityLabel={o.label}
            accessibilityState={{ selected }}
            style={{
              flex: 1,
              minHeight: ds.sizes.touchTarget - 8,
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: 12,
              borderRadius: radiusRoles.pill,
              backgroundColor: selected ? ds.colors.primary : ds.colors.card,
            }}
          >
            <Text
              variant="label"
              numberOfLines={1}
              style={{ color: selected ? ds.colors['primary-foreground'] : ds.colors.foreground }}
            >
              {o.label}
            </Text>
          </Tappable>
        );
      })}
    </View>
  );
}
