import { Switch, View } from 'react-native';

import type { SwitchRowProps } from '@marzi/ui-core';

import { Text } from './Text';
import { useDesignSystem } from './useTokens';

/** A setting: visible label and description, with a switch named by the label. */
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
    <View
      testID={testID}
      style={{
        minHeight: ds.sizes.listRowMinHeight,
        flexDirection: 'row',
        alignItems: 'center',
        gap: ds.sizes.cardPadding,
        paddingHorizontal: ds.sizes.cardPadding,
        paddingVertical: 8,
        opacity: disabled ? 0.5 : 1,
      }}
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
        accessibilityRole="switch"
        accessibilityLabel={label}
        accessibilityHint={description}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ false: ds.colors['border-strong'], true: ds.colors.primary }}
        thumbColor={ds.colors.card}
      />
    </View>
  );
}
