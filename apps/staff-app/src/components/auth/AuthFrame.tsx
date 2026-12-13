import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, type ComponentProps, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radiusRoles, shadows } from '@marzi/tokens/native';
import {
  HERO_OVERLAP,
  Hero,
  useDesignSystem,
  useKeyboardHeight,
  useReducedMotion,
} from '@marzi/ui-native';

type AuthHeroProps = Omit<ComponentProps<typeof Hero>, 'compact'>;

/**
 * The card a sign-in form sits on. It rises into the hero's rounded base, so
 * the instruction above and the field it is about read as one. Colours are
 * palette roles, so it follows Settings → Theme (dark for night duty).
 */
export function AuthSheet({ children }: { children: ReactNode }) {
  const ds = useDesignSystem();
  return (
    <View
      testID="auth-sheet"
      style={[
        styles.sheet,
        shadows.cardRaised,
        {
          marginTop: -ds.sizes.sectionGap * HERO_OVERLAP,
          marginHorizontal: ds.sizes.screenPadding,
          padding: ds.sizes.cardPaddingLg,
          gap: ds.sizes.sectionGap,
          borderRadius: radiusRoles.panel,
          backgroundColor: ds.colors.card,
          borderColor: ds.colors['card-border'],
        },
      ]}
    >
      {children}
    </View>
  );
}

/**
 * The frame of a sign-in step: the maroon hero, the form card, then anything
 * below it, all scrollable.
 *
 * Keeps the form above the keyboard. iOS uses KeyboardAvoidingView. Android is
 * edge-to-edge, so the window does not resize: the content gets the keyboard's
 * height as bottom room and scrolls to the end when it opens, and the hero
 * shrinks to its instruction. (Centred content used to leave the Get OTP
 * button under the number pad.)
 */
export function AuthFrame({
  hero,
  children,
  after,
}: {
  hero: AuthHeroProps;
  children: ReactNode;
  /** Below the card: help text, a secondary link. */
  after?: ReactNode;
}) {
  const ds = useDesignSystem();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const reduced = useReducedMotion();
  const scrollRef = useRef<ScrollView | null>(null);
  const keyboardOpen = keyboard > 0;

  useEffect(() => {
    if (!keyboardOpen) return undefined;
    const frame = requestAnimationFrame(() =>
      scrollRef.current?.scrollToEnd({ animated: !reduced }),
    );
    return () => cancelAnimationFrame(frame);
  }, [keyboardOpen, reduced]);

  const androidKeyboard = Platform.OS === 'android' ? keyboard : 0;

  return (
    <KeyboardAvoidingView
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar style="light" />
      <ScrollView
        ref={scrollRef}
        // NativeWind's JSX wrapper drops a ref on RN 0.81, so scrollToEnd() never
        // ran on a phone and the keyboard covered the field. Styled with `style`.
        cssInterop={false}
        contentContainerStyle={[
          styles.grow,
          {
            paddingBottom:
              (keyboardOpen ? 0 : insets.bottom) + ds.sizes.sectionGap + androidKeyboard,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Hero {...hero} compact={keyboardOpen} />
        <AuthSheet>{children}</AuthSheet>
        {after ? (
          <View
            style={[
              styles.after,
              {
                paddingHorizontal: ds.sizes.screenPadding,
                paddingTop: ds.sizes.sectionGap,
                gap: ds.sizes.sectionGap,
              },
            ]}
          >
            {after}
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  grow: { flexGrow: 1 },
  after: { alignItems: 'center' },
  sheet: { borderWidth: StyleSheet.hairlineWidth },
});
