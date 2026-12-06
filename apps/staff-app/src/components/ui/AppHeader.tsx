import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { IconButton, Text, useDesignSystem } from '@marzi/ui-native';

type AppHeaderProps = {
  title: string;
  /** Optional one-liner under the title, in the band's cream. */
  subtitle?: string;
  /** Hide the back button on tab roots. Defaults to shown. */
  showBack?: boolean;
  /** Custom back handler; defaults to router.back(). */
  onBack?: () => void;
  /** Optional right-side action slot (button, chip…). */
  right?: ReactNode;
};

/**
 * The staff screen header: the maroon band staff know, drawn from palette
 * roles so night duty (dark mode) gets dark-mode colours. Back is the
 * website's ivory circle at a full touch target (it was a 40dp circle); the
 * title is the screen's heading.
 */
export function AppHeader({ title, subtitle, showBack = true, onBack, right }: AppHeaderProps) {
  const ds = useDesignSystem();
  return (
    <View
      testID="app-header"
      style={[
        styles.band,
        { backgroundColor: ds.colors.primary, paddingHorizontal: ds.sizes.screenPadding },
      ]}
    >
      {showBack ? (
        <IconButton
          tone="inverse"
          icon="chevron-back"
          accessibilityLabel="Go back"
          onPress={onBack ?? (() => router.back())}
        />
      ) : null}
      <View style={styles.titles}>
        <Text
          variant="headline"
          accessibilityRole="header"
          numberOfLines={1}
          style={{ color: ds.colors['primary-foreground'] }}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            variant="caption"
            numberOfLines={1}
            style={{ color: ds.colors['primary-band-foreground'] }}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  band: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  titles: { flex: 1, gap: 2 },
});
