import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AccessibilityInfo, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radiusRoles, shadows } from '@marzi/tokens/native';
import type { ToastOptions } from '@marzi/ui-core';

import { Text } from './Text';
import { TextLink } from './TextLink';
import { useDesignSystem } from './useTokens';

/** Long enough for a slow reader; a longer message stays longer. */
const MIN_TOAST_MS = 4000;
const MS_PER_CHAR = 60;

type ToastApi = { show: (options: ToastOptions) => void };

const ToastContext = createContext<ToastApi>({ show: () => undefined });

/** `toast.show({ message })` — success and info feedback. Use ConfirmDialog to ask. */
export function useToast(): ToastApi {
  return useContext(ToastContext);
}

/**
 * Hosts toasts for the app. Replaces success `Alert.alert` calls, which block
 * the screen and ignore senior mode. A toast is announced to screen readers
 * and stays at least 4 s (longer for longer text); one at a time.
 */
export function ToastHost({ children }: { children: ReactNode }) {
  const ds = useDesignSystem();
  const insets = useSafeAreaInsets();
  const [current, setCurrent] = useState<ToastOptions | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((options: ToastOptions) => {
    if (timer.current) clearTimeout(timer.current);
    setCurrent(options);
    AccessibilityInfo.announceForAccessibility(options.message);
    const duration = Math.max(
      MIN_TOAST_MS,
      options.durationMs ?? 0,
      options.message.length * MS_PER_CHAR,
    );
    timer.current = setTimeout(() => setCurrent(null), duration);
  }, []);

  const api = useMemo(() => ({ show }), [show]);
  const tone = current?.tone ? ds.tones[current.tone] : null;

  return (
    <ToastContext.Provider value={api}>
      {children}
      {current ? (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: insets.bottom + 16,
            paddingHorizontal: ds.sizes.screenPadding,
          }}
        >
          <View
            accessibilityLiveRegion="polite"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              padding: ds.sizes.cardPadding,
              borderRadius: radiusRoles.card,
              backgroundColor: tone ? tone.surface : ds.colors.foreground,
              borderWidth: tone ? 1 : 0,
              borderColor: tone?.border,
              ...shadows.cardRaised,
            }}
          >
            <Text
              variant="bodyStrong"
              style={{ flex: 1, color: tone ? tone.ink : ds.colors.background }}
            >
              {current.message}
            </Text>
            {current.action ? (
              <TextLink onPress={current.action.onPress}>{current.action.label}</TextLink>
            ) : null}
          </View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}
