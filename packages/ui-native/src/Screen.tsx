import { useEffect, useRef, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useKeyboardHeight } from './useKeyboardHeight';
import { useReducedMotion } from './useReducedMotion';
import { useDesignSystem } from './useTokens';

export type ScreenProps = {
  children: ReactNode;
  /** A Hero or ScreenHeader; it handles the top safe area itself. */
  header?: ReactNode;
  /** Sticky actions above the home indicator (e.g. the primary button). */
  footer?: ReactNode;
  /**
   * Scrolls by default; set false for a screen that brings its own list. That
   * list owns its end room (contentContainerStyle): the frame leaves the
   * bottom alone, apart from the keyboard, so it never clips the list.
   */
  scroll?: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
  /** Padding around the content; off for full-bleed bands. */
  padded?: boolean;
  testID?: string;
};

/**
 * The frame of a screen: header, scrolling content, sticky footer.
 *
 * Keeps the focused field and the footer above the keyboard. iOS uses
 * KeyboardAvoidingView. Android (edge-to-edge since Expo 54) does not resize
 * the window, so the content gets the keyboard's height as bottom room and
 * scrolls to the end when the keyboard opens — without it the keyboard
 * covered the OTP boxes and the Verify button.
 */
export function Screen({
  children,
  header,
  footer,
  scroll = true,
  onRefresh,
  refreshing = false,
  padded = true,
  testID,
}: ScreenProps) {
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
  const bottomInset = footer || keyboardOpen ? 0 : insets.bottom;
  const contentStyle = {
    flexGrow: 1,
    paddingHorizontal: padded ? ds.sizes.screenPadding : 0,
    paddingTop: padded ? ds.sizes.sectionGap : 0,
    paddingBottom: scroll ? ds.sizes.sectionGap + bottomInset + androidKeyboard : androidKeyboard,
    gap: ds.sizes.sectionGap,
  };

  return (
    <KeyboardAvoidingView
      testID={testID}
      style={{ flex: 1, backgroundColor: ds.colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {header}
      {scroll ? (
        <ScrollView
          ref={scrollRef}
          // NativeWind's JSX wrapper drops a ref on RN 0.81, so scrollToEnd() never
          // ran on a phone and the keyboard covered the field. Styled with `style`.
          cssInterop={false}
          contentContainerStyle={contentStyle}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          refreshControl={
            onRefresh ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor={ds.colors['primary-ink']}
                colors={[ds.colors['primary-ink']]}
              />
            ) : undefined
          }
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, contentStyle]}>{children}</View>
      )}
      {footer ? (
        <View
          style={{
            paddingHorizontal: ds.sizes.screenPadding,
            paddingTop: 12,
            paddingBottom: keyboardOpen ? 12 : insets.bottom + 12,
            backgroundColor: ds.colors.card,
            borderTopWidth: 1,
            borderTopColor: ds.colors.border,
            gap: 10,
          }}
        >
          {footer}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}
