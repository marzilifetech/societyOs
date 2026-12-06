import { Ionicons } from '@expo/vector-icons';
import { useCallback, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconButton } from './IconButton';
import { Tappable } from './Tappable';
import { useDesignSystem } from './useTokens';

export type AppUpdateBannerProps = {
  /** Store URL to open on tap. */
  url: string;
  /** Server-supplied copy; falls back to a sensible default. */
  message: string | null;
};

/**
 * Slim dismissible banner shown when the installed version is below
 * `recommended` but above `min`, in the design system's `info` tone for the
 * current scheme.
 *
 * Tapping the row opens the update URL. Tapping the X hides the banner for
 * THIS SESSION ONLY — dismissal is intentionally not persisted, because the
 * next foreground should remind them again until they actually update. Both
 * are full touch targets (48dp, 56dp in senior mode); the row was 44 and the
 * X 32.
 *
 * It sits above the navigator (zIndex 8500 vs 8000) so a user with both an
 * outdated app and no connection sees the update nudge first: the update is the
 * more critical fix.
 */
export function AppUpdateBanner({ url, message }: AppUpdateBannerProps) {
  const ds = useDesignSystem();
  const tone = ds.tones.info;
  const [dismissed, setDismissed] = useState(false);

  const onTap = useCallback(() => {
    Linking.openURL(url).catch((err: unknown) => {
      // No store handler on this device: the banner stays, nothing crashes.
      console.warn('[AppUpdateBanner] could not open the store', err);
    });
  }, [url]);

  const onDismiss = useCallback(() => setDismissed(true), []);

  if (dismissed) return null;

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safe, { backgroundColor: tone.surface }]}
      pointerEvents="box-none"
    >
      <View style={[styles.row, { backgroundColor: tone.surface, borderBottomColor: tone.border }]}>
        <Tappable
          onPress={onTap}
          accessibilityRole="button"
          accessibilityLabel="A new version is available. Tap to update."
          style={[styles.tap, { minHeight: ds.sizes.touchTarget }]}
          pressedStyle={styles.tapPressed}
        >
          <View style={[styles.iconCircle, { backgroundColor: ds.colors.background }]}>
            <Ionicons name="cloud-download" size={16} color={tone.ink} />
          </View>
          <Text style={[styles.text, { color: tone.ink }]} numberOfLines={2}>
            {message ?? 'A newer version is ready. Tap to update.'}
          </Text>
          <Ionicons name="chevron-forward" size={16} color={tone.ink} />
        </Tappable>
        <IconButton
          icon="close"
          accessibilityLabel="Dismiss update notice for now"
          onPress={onDismiss}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 8500,
    elevation: 18,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    paddingLeft: 10,
    paddingRight: 2,
    gap: 4,
  },
  tap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  tapPressed: { opacity: 0.85 },
  iconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
  },
});
