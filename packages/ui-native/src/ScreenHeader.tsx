import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { ScreenHeaderProps } from '@marzi/ui-core';

import { IconButton } from './IconButton';
import { Text } from './Text';
import { useDesignSystem } from './useTokens';

/**
 * The page header: a named back button (always visible when there is
 * somewhere to go back to), the title as a heading, and an actions slot.
 * `large` puts the title under the bar, as on content pages; `onBand` sits on
 * a cream band.
 */
export function ScreenHeader({
  title,
  subtitle,
  onBack,
  actions,
  variant = 'compact',
  testID,
}: ScreenHeaderProps) {
  const ds = useDesignSystem();
  const insets = useSafeAreaInsets();
  const large = variant === 'large';
  // A large title sits under its own bar only when something sits in the bar;
  // on a tab there is no back button, and the empty row was a blank band.
  const bar = !large || onBack != null || actions != null;
  return (
    <View
      testID={testID}
      style={{
        paddingTop: insets.top + 8,
        paddingBottom: large ? ds.sizes.sectionGap : 8,
        paddingHorizontal: ds.sizes.screenPadding - 8,
        backgroundColor: variant === 'onBand' ? ds.colors.band : ds.colors.background,
        borderBottomWidth: variant === 'compact' ? 1 : 0,
        borderBottomColor: ds.colors.border,
        gap: 4,
      }}
    >
      {bar ? (
        <View
          testID="screen-header-bar"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            minHeight: ds.sizes.touchTarget,
            gap: 4,
          }}
        >
          {onBack ? (
            <IconButton icon="chevron-back" accessibilityLabel="Go back" onPress={onBack} />
          ) : null}
          {large ? (
            <View style={{ flex: 1 }} />
          ) : (
            <View style={{ flex: 1, paddingHorizontal: 8 }}>
              <Text variant="headline" accessibilityRole="header" numberOfLines={1}>
                {title}
              </Text>
              {subtitle ? (
                <Text variant="caption" tone="muted" numberOfLines={1}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
          )}
          {actions ? (
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>{actions}</View>
          ) : null}
        </View>
      ) : null}
      {large ? (
        <View style={{ paddingHorizontal: 8, gap: 4 }}>
          <Text variant="title1" accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? (
            <Text variant="body" tone="muted">
              {subtitle}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
