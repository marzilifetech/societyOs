import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import type { TextFieldProps } from '@marzi/ui-core';

import { Text } from './Text';
import { useDesignSystem } from './useTokens';

/**
 * A labelled text field. The label is always visible above the field (a
 * placeholder vanishes as soon as you type) and names the input for screen
 * readers. The edge is `border-strong` (3:1), thickening to the focus ring;
 * an error turns it destructive AND says what to do, announced politely.
 */
export function TextField({
  label,
  value,
  onChangeText,
  onBlur,
  hint,
  error,
  prefix,
  placeholder,
  keyboardType = 'default',
  secureTextEntry,
  autoComplete,
  maxLength,
  disabled = false,
  testID,
}: TextFieldProps) {
  const ds = useDesignSystem();
  const [focused, setFocused] = useState(false);
  let edge: string = ds.colors['border-strong'];
  if (focused) edge = ds.colors.ring;
  if (error) edge = ds.tones.danger.ink;
  const edgeWidth = error || focused ? 2 : 1;

  return (
    <View testID={testID} style={{ gap: 6, opacity: disabled ? 0.5 : 1 }}>
      <Text variant="label">{label}</Text>
      <View
        testID={testID ? `${testID}-box` : undefined}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: ds.sizes.controlHeight,
          borderRadius: radiusRoles.control,
          borderWidth: edgeWidth,
          // Keep the text from shifting when the edge thickens.
          paddingHorizontal: ds.sizes.cardPadding - (edgeWidth - 1),
          borderColor: edge,
          backgroundColor: ds.colors.card,
          gap: 8,
        }}
      >
        {prefix ? (
          <Text variant="bodyStrong" tone="muted">
            {prefix}
          </Text>
        ) : null}
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          value={value}
          onChangeText={onChangeText}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
          placeholder={placeholder}
          placeholderTextColor={ds.colors['muted-foreground']}
          keyboardType={keyboardType}
          secureTextEntry={secureTextEntry}
          autoComplete={autoComplete as never}
          maxLength={maxLength}
          editable={!disabled}
          maxFontSizeMultiplier={2}
          style={{
            flex: 1,
            fontSize: ds.sizes.fontLg,
            color: ds.colors.foreground,
            paddingVertical: 10,
          }}
        />
      </View>
      {error ? (
        <View testID={testID ? `${testID}-error` : undefined} accessibilityLiveRegion="polite">
          <Text variant="caption" tone="destructive">
            {error}
          </Text>
        </View>
      ) : null}
      {!error && hint ? (
        <Text variant="caption" tone="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}
