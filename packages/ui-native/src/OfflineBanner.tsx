import { Ionicons } from '@expo/vector-icons';
import { useContext } from 'react';
import { View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import type { OfflineBannerProps } from '@marzi/ui-core';

import { Text } from './Text';
import { useDesignSystem } from './useTokens';

/** Vertical breathing room inside the strip, below the status bar. */
const STRIP_PADDING_Y = 12;

/**
 * "No internet connection" across the top of the app while the phone is
 * offline. Each app mounts it above its navigator, from its own NetInfo
 * subscription.
 *
 * - In-flow, not overlaid, so it never covers a screen's header or back button.
 * - Padded by the status-bar inset: the apps draw edge-to-edge, and unpadded
 *   its text ran under the clock and battery icons. Context, not
 *   useSafeAreaInsets(), so no provider (tests, very early boot) means no
 *   inset rather than a crash.
 * - A plain View, deliberately not animated. A fade from opacity 0 never
 *   reached a view mounted after its screen's first render on this React
 *   Native setup, and this one only mounts when the phone goes offline:
 *   residents got an empty band instead of the message.
 * - An icon as well as the warning colour, so colour is never the only signal.
 */
export function OfflineBanner({ testID = 'network-banner' }: OfflineBannerProps) {
  const ds = useDesignSystem();
  const tone = ds.tones.warning;
  const topInset = useContext(SafeAreaInsetsContext)?.top ?? 0;
  return (
    <View
      testID={testID}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingTop: topInset + STRIP_PADDING_Y,
        paddingBottom: STRIP_PADDING_Y,
        paddingHorizontal: ds.sizes.screenPadding,
        backgroundColor: tone.surface,
        borderBottomWidth: 1,
        borderBottomColor: tone.border,
      }}
    >
      <Ionicons
        name="cloud-offline-outline"
        size={ds.sizes.iconSm}
        color={tone.ink}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
      <Text variant="label" style={{ color: tone.ink, textAlign: 'center', flexShrink: 1 }}>
        No internet connection — please check your Wi-Fi or mobile data
      </Text>
    </View>
  );
}
