import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import type { ChipGroupProps } from '@marzi/ui-core';

import { Tappable } from './Tappable';
import { Text } from './Text';
import { useDesignSystem } from './useTokens';

/**
 * Filter chips. Single-select chips are radios, multi-select are checkboxes,
 * so a screen reader says what pressing one does. Each is at least the touch
 * target tall (48, 56 in senior mode). A selected chip is maroon with a white
 * label AND carries a tick, so colour is never the only signal.
 */
export function ChipGroup<T extends string>({
  options,
  value,
  onChange,
  multiple = false,
  accessibilityLabel,
  testID,
}: ChipGroupProps<T>) {
  const ds = useDesignSystem();
  const toggle = (v: T) => {
    if (!multiple) {
      onChange([v]);
      return;
    }
    onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  };
  return (
    <View
      testID={testID}
      accessibilityRole={multiple ? undefined : 'radiogroup'}
      accessibilityLabel={accessibilityLabel}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
    >
      {options.map((o) => {
        const selected = value.includes(o.value);
        return (
          <Tappable
            key={o.value}
            onPress={() => toggle(o.value)}
            accessibilityRole={multiple ? 'checkbox' : 'radio'}
            accessibilityLabel={o.label}
            accessibilityState={{ checked: selected }}
            style={{
              minHeight: ds.sizes.touchTarget,
              paddingHorizontal: ds.sizes.cardPadding,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              borderRadius: radiusRoles.pill,
              borderWidth: 1,
              borderColor: selected ? ds.colors.primary : ds.colors['border-strong'],
              backgroundColor: selected ? ds.colors.primary : ds.colors.card,
            }}
          >
            {selected ? (
              <Ionicons
                name="checkmark"
                size={ds.sizes.iconSm}
                color={ds.colors['primary-foreground']}
                accessibilityElementsHidden
                importantForAccessibility="no"
              />
            ) : null}
            <Text
              variant="label"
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
