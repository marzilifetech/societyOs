/**
 * focusWithKeyboard: tapping a code / PIN field must bring the keyboard back.
 *
 * On Android, focus() on a field that already has focus does nothing, so a
 * field whose keyboard was closed (Back, a swipe down) has to be blurred and
 * focused again. A field that is not focused only needs focus(), and a field
 * whose keyboard is still open is left alone so the tap doesn't flicker it.
 *
 * These pin the logic only. On a phone the ref itself also has to survive
 * NativeWind's JSX wrapper, which drops it unless the TextInput carries
 * cssInterop={false} — the lint rule marzi/ref-needs-css-interop-off enforces it.
 */
import { createRef } from 'react';
import { Keyboard, type TextInput } from 'react-native';

import { focusWithKeyboard } from './OtpField';

function fieldRef(focused: boolean) {
  const field = {
    isFocused: jest.fn(() => focused),
    blur: jest.fn(),
    focus: jest.fn(),
  };
  const ref = createRef<TextInput>();
  (ref as { current: unknown }).current = field;
  return { ref, field };
}

beforeEach(() => {
  jest
    .spyOn(globalThis, 'requestAnimationFrame')
    .mockImplementation((cb: (time: number) => void) => {
      cb(0);
      return 0;
    });
});
afterEach(() => jest.restoreAllMocks());

it('blurs and refocuses a focused field whose keyboard was closed', () => {
  jest.spyOn(Keyboard, 'isVisible').mockReturnValue(false);
  const { ref, field } = fieldRef(true);
  focusWithKeyboard(ref);
  expect(field.blur).toHaveBeenCalledTimes(1);
  expect(field.focus).toHaveBeenCalledTimes(1);
  expect(field.blur.mock.invocationCallOrder[0]).toBeLessThan(
    field.focus.mock.invocationCallOrder[0],
  );
});

it('leaves a focused field with its keyboard open alone', () => {
  jest.spyOn(Keyboard, 'isVisible').mockReturnValue(true);
  const { ref, field } = fieldRef(true);
  focusWithKeyboard(ref);
  expect(field.blur).not.toHaveBeenCalled();
  expect(field.focus).not.toHaveBeenCalled();
});

it('just focuses a field that is not focused', () => {
  const { ref, field } = fieldRef(false);
  focusWithKeyboard(ref);
  expect(field.blur).not.toHaveBeenCalled();
  expect(field.focus).toHaveBeenCalledTimes(1);
});

it('does nothing without a field', () => {
  const ref = createRef<TextInput>();
  expect(() => focusWithKeyboard(ref)).not.toThrow();
});
