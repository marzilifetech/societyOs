import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { Text, useDesignSystem } from '@marzi/ui-native';

/**
 * A labelled multi-line note, drawn like ui-native's TextField (which is
 * single-line only): label above, strong edge, ring while focused.
 */
export function NoteField({
  label,
  value,
  onChangeText,
  placeholder,
  maxLength,
  minHeight = 110,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  maxLength?: number;
  minHeight?: number;
}) {
  const ds = useDesignSystem();
  const [focused, setFocused] = useState(false);
  const edge = focused ? 2 : 1;
  return (
    <View style={styles.field}>
      <Text variant="label">{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        placeholder={placeholder}
        placeholderTextColor={ds.colors['muted-foreground']}
        multiline
        textAlignVertical="top"
        maxLength={maxLength}
        maxFontSizeMultiplier={2}
        style={[
          styles.input,
          {
            minHeight,
            borderRadius: radiusRoles.control,
            borderWidth: edge,
            borderColor: focused ? ds.colors.ring : ds.colors['border-strong'],
            backgroundColor: ds.colors.card,
            color: ds.colors.foreground,
            fontSize: ds.sizes.fontLg,
            padding: ds.sizes.cardPadding - (edge - 1),
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  input: { paddingTop: 12 },
});
