import type { RefObject } from 'react';
import { Keyboard, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { palette, ramps, tones } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { toAsciiDigits } from '@societyos/mobile-core';

import { useTheme } from '@/hooks/useTheme';

export type OtpCodeFieldProps = {
  value: string;
  onChange: (digits: string) => void;
  length: number;
  inputRef: RefObject<TextInput | null>;
  focused: boolean;
  onFocusChange: (focused: boolean) => void;
  /** The last code was wrong: boxes turn red and the box to type in is ringed. */
  error?: boolean;
  /** Typing is blocked (e.g. locked out after too many wrong codes). */
  disabled?: boolean;
};

/**
 * Focus the code field AND bring the keyboard up.
 *
 * On Android, focus() on a field that already has focus does nothing, so once
 * the keyboard was dismissed (back button, a wrong code) tapping the boxes
 * could not bring it back and the code could not be typed. Blur first, then
 * focus on the next frame.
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
 * ONE real input behind `length` drawn boxes.
 *
 * Four separate inputs meant juggling refs and focus: tapping a middle box let
 * you type out of order, backspace hopped unpredictably, and autofill put the
 * whole code into a single box that kept one character. With one field, digits
 * fill left to right, backspace just works, and paste/autofill land correctly.
 *
 * The input stays editable while the code is being checked. Making it
 * read-only took the focus away, which on Android closes the keyboard, so a
 * resident who typed a wrong code had to tap the boxes to get it back.
 */
export function OtpCodeField({
  value,
  onChange,
  length,
  inputRef,
  focused,
  onFocusChange,
  error = false,
  disabled = false,
}: OtpCodeFieldProps) {
  const t = useTheme();
  const { danger } = tones;
  const activeIndex = Math.min(value.length, length - 1);

  return (
    <View>
      <Pressable
        onPress={() => focusWithKeyboard(inputRef)}
        style={[styles.row, { gap: t.cardPadding - 4 }]}
        // The real control for a screen reader is the TextInput below.
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        testID="otp-boxes"
      >
        {Array.from({ length }).map((_, i) => {
          const char = value[i] ?? '';
          const active = focused && !disabled && i === activeIndex;
          // Every outline clears 3:1 on the white card (non-text UI, WCAG):
          // the tone's own light border would be about 1.4:1.
          const borderColor = error
            ? danger.ink
            : active || char
              ? palette.primary
              : palette['muted-foreground'];
          return (
            <View
              key={i}
              testID={`otp-box-${i}`}
              style={[
                styles.box,
                {
                  height: t.touchTargetLg + 8,
                  borderRadius: t.radiusLg,
                  borderColor,
                  // The box you type into next is ringed, thicker on a wrong code.
                  borderWidth: active ? (error ? 3 : 2) : 1,
                  backgroundColor: error
                    ? danger.surface
                    : char || active
                      ? palette.card
                      : ramps.primary['50'],
                  opacity: disabled ? 0.5 : 1,
                },
              ]}
            >
              <Text variant="title1" style={styles.digit}>
                {char}
              </Text>
              {active && !char ? (
                <View
                  style={[
                    styles.caret,
                    { height: t.font3xl, backgroundColor: error ? danger.ink : palette.primary },
                  ]}
                />
              ) : null}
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
        onFocus={() => onFocusChange(true)}
        onBlur={() => onFocusChange(false)}
        keyboardType="number-pad"
        inputMode="numeric"
        // Native one-time-code affordances: Android offers the SMS code above
        // the keyboard, iOS on the QuickType bar.
        autoComplete="sms-otp"
        textContentType="oneTimeCode"
        importantForAutofill="yes"
        maxLength={length}
        editable={!disabled}
        autoFocus={!disabled}
        caretHidden
        style={styles.hiddenInput}
        accessibilityLabel={`Enter the ${length} digit code`}
        accessibilityHint="The code fills in automatically when the SMS arrives"
        testID="otp-input"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  digit: { fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row' },
  box: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  caret: { position: 'absolute', width: 2, borderRadius: 1 },
  // Off-screen rather than opacity:0 — a zero-opacity input still renders a
  // selection handle on some Android skins, which floats over the boxes.
  hiddenInput: { position: 'absolute', opacity: 0, height: 1, width: 1, top: -100 },
});
