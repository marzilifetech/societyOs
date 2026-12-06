import { useState } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import type { TextFieldProps as ContractTextFieldProps } from '@marzi/ui-core';

import { Text } from './Text';
import { useDesignSystem } from './useTokens';

export type TextFieldProps = ContractTextFieldProps & {
  /** Several lines (a note, a description): starts at the top, shows the room. */
  multiline?: boolean;
  /** How many lines of room a multiline field shows before it scrolls. Default 4. */
  lines?: number;
};

/**
 * iOS autofills from `textContentType`, not `autoComplete`. Without it a field
 * takes whatever the field before it took — a phone number into the email.
 */
const IOS_CONTENT_TYPE: Record<string, TextInputProps['textContentType']> = {
  name: 'name',
  email: 'emailAddress',
  tel: 'telephoneNumber',
  'one-time-code': 'oneTimeCode',
  'postal-code': 'postalCode',
  off: 'none',
};
const CAPITALISE: Record<string, TextInputProps['autoCapitalize']> = {
  name: 'words',
  email: 'none',
};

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
  onFocus,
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
  multiline = false,
  lines = 4,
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
          onFocus={() => {
            setFocused(true);
            onFocus?.();
          }}
          onBlur={() => {
            setFocused(false);
            onBlur?.();
          }}
          placeholder={placeholder}
          placeholderTextColor={ds.colors['muted-foreground']}
          keyboardType={keyboardType}
          secureTextEntry={secureTextEntry}
          autoComplete={autoComplete as never}
          textContentType={autoComplete ? IOS_CONTENT_TYPE[autoComplete] : undefined}
          autoCapitalize={autoComplete ? CAPITALISE[autoComplete] : undefined}
          autoCorrect={autoComplete === 'email' ? false : undefined}
          maxLength={maxLength}
          editable={!disabled}
          maxFontSizeMultiplier={2}
          multiline={multiline || undefined}
          textAlignVertical={multiline ? 'top' : undefined}
          style={{
            flex: 1,
            fontSize: ds.sizes.fontLg,
            color: ds.colors.foreground,
            paddingVertical: 10,
            minHeight: multiline
              ? Math.round(lines * ds.sizes.fontLg * ds.sizes.lineHeightBase) + 20
              : undefined,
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
