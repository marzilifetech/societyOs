import { Ionicons } from '@expo/vector-icons';
import { useCallback, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette as semanticPalette, tones } from '@marzi/tokens/native';

import { Tappable } from './Tappable';

/**
 * The four colours this banner uses. Taken as a prop ONLY as a migration
 * seam — see the note at the foot of this file.
 */
export type BannerPalette = {
  /** Banner background. */
  surface: string;
  /** Hairline under the banner. */
  border: string;
  /** Icon and label. */
  ink: string;
  /** The icon's circular backing. */
  iconBacking: string;
  /** The dismiss glyph, which is deliberately quieter than `ink`. */
  dismissInk: string;
};

/**
 * The default: the `info` tone from @marzi/tokens, which is contrast-tested.
 * Neither app uses exactly this yet — see the migration note.
 */
export const DEFAULT_BANNER_PALETTE: BannerPalette = {
  surface: tones.info.surface,
  border: tones.info.border,
  ink: tones.info.ink,
  // The icon's circular backing is the page surface, not a tone.
  iconBacking: semanticPalette.background,
  dismissInk: tones.neutral.ink,
};

export type AppUpdateBannerProps = {
  /** Store URL to open on tap. */
  url: string;
  /** Server-supplied copy; falls back to a sensible default. */
  message: string | null;
  /** Transitional — see the migration note. */
  palette?: BannerPalette;
};

/**
 * Slim dismissible banner shown when the installed version is below
 * `recommended` but above `min`.
 *
 * Tapping the row opens the update URL. Tapping the small X hides the banner
 * for THIS SESSION ONLY — dismissal is intentionally not persisted, because the
 * next foreground should remind them again until they actually update.
 *
 * It sits above the navigator (zIndex 8500 vs 8000) so a user with both an
 * outdated app and no connection sees the update nudge first: the update is the
 * more critical fix.
 *
 * ── Migration note: why `palette` is a prop ──────────────────────────────────
 * The two copies of this component had diverged by 20 lines: 16 of comment text
 * and FOUR colour values — staff-app's `#DBEAFE`/`#93C5FD`/`#1E3A8A` against
 * resident-app's `#EAF1FD`/`rgba(29,78,216,0.16)`/`#1D4ED8`. Every piece of
 * logic, every size, every layout rule was identical.
 *
 * Unifying on one palette is correct and it changes pixels in at least one app.
 * So the colours come in as a prop with a token-derived default, each app's
 * shim passes its CURRENT values explicitly, and the shared 97 lines of logic
 * collapse to one implementation today with zero visual change.
 *
 * Deleting those two overrides is then a four-line, isolated, reviewable pixel
 * change — which is a far better thing to put in front of a human than a
 * 97-line extraction that also happens to recolour a banner.
 */
export function AppUpdateBanner({
  url,
  message,
  palette = DEFAULT_BANNER_PALETTE,
}: AppUpdateBannerProps) {
  const [dismissed, setDismissed] = useState(false);

  const onTap = useCallback(() => {
    // A failed openURL is not worth surfacing: the banner is a nudge, and the
    // user can always reach the store themselves.
    Linking.openURL(url).catch(() => undefined);
  }, [url]);

  const onDismiss = useCallback(() => setDismissed(true), []);

  if (dismissed) return null;

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safe, { backgroundColor: palette.surface }]}
      pointerEvents="box-none"
    >
      <View
        style={[
          styles.row,
          { backgroundColor: palette.surface, borderBottomColor: palette.border },
        ]}
      >
        <Tappable
          onPress={onTap}
          accessibilityRole="button"
          accessibilityLabel="A new version is available. Tap to update."
          style={styles.tap}
          pressedStyle={styles.tapPressed}
          hitSlop={4}
        >
          <View style={[styles.iconCircle, { backgroundColor: palette.iconBacking }]}>
            <Ionicons name="cloud-download" size={16} color={palette.ink} />
          </View>
          <Text style={[styles.text, { color: palette.ink }]} numberOfLines={2}>
            {message ?? 'A newer version is ready. Tap to update.'}
          </Text>
          <Ionicons name="chevron-forward" size={16} color={palette.ink} />
        </Tappable>
        <Pressable
          onPress={onDismiss}
          accessibilityRole="button"
          accessibilityLabel="Dismiss update notice for now"
          style={styles.close}
          hitSlop={8}
        >
          <Ionicons name="close" size={16} color={palette.dismissInk} />
        </Pressable>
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
    paddingHorizontal: 10,
    paddingVertical: 8,
    // 44 is the floor even in the default scale: this row is tappable.
    minHeight: 44,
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
  close: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
  },
});
