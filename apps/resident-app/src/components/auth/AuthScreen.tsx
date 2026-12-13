import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useTheme } from '@/hooks/useTheme';

import { AuthHero, type AuthHeroProps } from './AuthHero';

/**
 * The frame of a sign-in step: the maroon hero, then the form, scrollable.
 *
 * Keeps the form above the keyboard. On iOS KeyboardAvoidingView does that.
 * On Android the app is edge-to-edge, so the window does not resize for the
 * keyboard: without the extra space below, the code boxes and the Verify button
 * sat under the keyboard. While the keyboard is open the hero also shrinks to
 * its instruction and the view scrolls to the form's last control.
 */
export function AuthScreen({ hero, children }: { hero: AuthHeroProps; children: ReactNode }) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const keyboardHeight = useKeyboardHeight();
  const keyboardOpen = keyboardHeight > 0;
  const scrollRef = useRef<ScrollView | null>(null);

  useEffect(() => {
    if (!keyboardOpen) return;
    // After the layout has taken the new space.
    const frame = requestAnimationFrame(() =>
      scrollRef.current?.scrollToEnd({ animated: !reducedMotion }),
    );
    return () => cancelAnimationFrame(frame);
  }, [keyboardOpen, reducedMotion]);

  const keyboardSpace = Platform.OS === 'android' ? keyboardHeight : 0;

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: t.bgPrimary }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar style="light" />
      <ScrollView
        ref={scrollRef}
        // NativeWind's JSX wrapper drops a ref on RN 0.81, so scrollToEnd() never
        // ran on a phone and the keyboard covered the field. Styled with `style`.
        cssInterop={false}
        contentContainerStyle={[
          styles.content,
          {
            paddingBottom:
              (keyboardOpen ? t.sectionGap : insets.bottom + t.sectionGap) + keyboardSpace,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <AuthHero {...hero} compact={keyboardOpen} />
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1 },
});
