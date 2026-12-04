import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

/**
 * Height of the on-screen keyboard, 0 while it is closed.
 *
 * The Android app is edge-to-edge (Expo 54), so `adjustResize` no longer
 * shrinks the window for the keyboard: it is drawn OVER the screen. A form low
 * on the page — the sign-in code boxes and their Verify button — ended up
 * hidden under it, and typing looked like it did nothing. Screens add this
 * height as space at the bottom so the form can scroll above the keyboard.
 */
export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);

  useEffect(() => {
    // iOS reports before the animation, so the layout moves with the keyboard.
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, (e) => setHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener(hideEvent, () => setHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return height;
}
