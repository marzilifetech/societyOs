import { Switch, View } from 'react-native';

import type { SwitchRowProps } from '@marzi/ui-core';

import { Tappable } from './Tappable';
import { Text } from './Text';
import { useDesignSystem } from './useTokens';

/**
 * A setting that applies at once: visible label and description.
 *
 * The whole row is the switch — to a finger and to a screen reader (one
 * switch, named by the label, described by the description). The system
 * switch alone is about 51×31: under the 48px target, and the hardest thing on
 * the row to hit. It stays as the picture, and still flips when pressed.
 */
export function SwitchRow({
  label,
  description,
  value,
  onValueChange,
  disabled = false,
  testID,
}: SwitchRowProps) {
  const ds = useDesignSystem();
  return (
    <Tappable
      testID={testID}
      onPress={() => onValueChange(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={description}
      accessibilityState={{ checked: value, disabled }}
      style={{
        minHeight: ds.sizes.listRowMinHeight,
        flexDirection: 'row',
        alignItems: 'center',
        gap: ds.sizes.cardPadding,
        paddingHorizontal: ds.sizes.cardPadding,
        paddingVertical: 8,
        opacity: disabled ? 0.5 : 1,
      }}
      pressedStyle={{ backgroundColor: ds.colors.muted }}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyStrong">{label}</Text>
        {description ? (
          <Text variant="caption" tone="muted">
            {description}
          </Text>
        ) : null}
      </View>
      <Switch
        testID={testID ? `${testID}-switch` : undefined}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        // The row is the switch to a screen reader; this is its picture.
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        trackColor={{ false: ds.colors['border-strong'], true: ds.colors.primary }}
        thumbColor={ds.colors.card}
      />
    </Tappable>
  );
}
