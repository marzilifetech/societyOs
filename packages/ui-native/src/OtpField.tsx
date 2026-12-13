import { useRef, useState, type RefObject } from 'react';
import { Keyboard, Pressable, TextInput, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { toAsciiDigits, type OtpFieldProps } from '@marzi/ui-core';

import { Text } from './Text';
import { useDesignSystem } from './useTokens';

/**
 * Focus a field AND bring the keyboard up. On Android, focus() on a field that
 * already has focus does nothing, so once the keyboard was dismissed (back
 * button, a wrong code) it could not be brought back. Blur first, then focus
 * on the next frame.
 */
export function focusWithKeyboard(inputRef: RefObject<TextInput | null>): void {
  const input = inputRef.current;
  if (!input) return;
  if (input.isFocused()) {
    if (Keyboard.isVisible()) return;
    input.blur();
  }
  requestAnimationFrame(() => inputRef.current?.focus());
}

/**
 * ONE real input behind `length` drawn boxes, so digits fill left to right,
 * backspace just works, and paste / SMS autofill land correctly. After a wrong
 * code the boxes turn destructive and the box to type next is ringed; the
 * input stays editable (a read-only input closed the keyboard on Android).
 * Regional numerals (९८७६) are converted to 0–9.
 */
export function OtpField({
  value,
  onChange,
  length,
  error = false,
  disabled = false,
  testID,
}: OtpFieldProps) {
  const ds = useDesignSystem();
  const inputRef = useRef<TextInput | null>(null);
  const [focused, setFocused] = useState(false);
  const activeIndex = Math.min(value.length, length - 1);
  const { danger } = ds.tones;

  return (
    <View testID={testID}>
      <Pressable
        testID={testID ? `${testID}-boxes` : undefined}
        onPress={() => focusWithKeyboard(inputRef)}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ flexDirection: 'row', gap: ds.sizes.cardPadding - 4 }}
      >
        {Array.from({ length }).map((_, i) => {
          const char = value[i] ?? '';
          const active = focused && !disabled && i === activeIndex;
          let borderColor: string = ds.colors['border-strong'];
          if (active || char) borderColor = ds.colors.ring;
          if (error) borderColor = danger.ink;
          let borderWidth = 1;
          if (active) borderWidth = error ? 3 : 2;
          return (
            <View
              key={i}
              testID={testID ? `${testID}-box-${i}` : undefined}
              style={{
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                height: ds.sizes.touchTargetLg + 8,
                borderRadius: radiusRoles.control,
                borderColor,
                borderWidth,
                backgroundColor: error ? danger.surface : ds.colors.card,
                opacity: disabled ? 0.5 : 1,
              }}
            >
              <Text variant="title1" style={{ fontVariant: ['tabular-nums'] }}>
                {char}
              </Text>
            </View>
          );
        })}
      </Pressable>
      <TextInput
        ref={inputRef}
        // NativeWind's JSX wrapper drops a ref on RN 0.81's TextInput, so focus()
        // silently did nothing on a phone. Opt out: this field is styled with `style`.
        cssInterop={false}
        value={value}
        onChangeText={(text) => onChange(toAsciiDigits(text).slice(0, length))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        inputMode="numeric"
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        importantForAutofill="yes"
        maxLength={length}
        editable={!disabled}
        autoFocus={!disabled}
        caretHidden
        accessibilityLabel={`Enter the ${length} digit code`}
        accessibilityHint="The code fills in automatically when the SMS arrives"
        // Off-screen rather than opacity 0: some Android skins draw a selection
        // handle for a zero-opacity input, floating over the boxes.
        style={{ position: 'absolute', opacity: 0, height: 1, width: 1, top: -100 }}
      />
    </View>
  );
}
