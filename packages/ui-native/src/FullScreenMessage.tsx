import { Ionicons } from '@expo/vector-icons';
import { useContext, type ComponentProps, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaInsetsContext, initialWindowMetrics } from 'react-native-safe-area-context';

import { Heading } from './Heading';
import { Text } from './Text';
import { useDesignSystem } from './useTokens';

type IconName = ComponentProps<typeof Ionicons>['name'];

export type FullScreenMessageProps = {
  icon: IconName;
  title: string;
  body: string;
  /** Full-width actions, the primary one first. */
  children?: ReactNode;
  /** A quieter line under the actions. */
  footnote?: ReactNode;
  testID?: string;
};

const NO_INSETS = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * A whole screen that says one thing and offers one way forward: the crash
 * screen, the update blocker.
 *
 * Reads the safe-area context directly instead of `useSafeAreaInsets()`, which
 * THROWS outside a SafeAreaProvider — and the crash screen renders above it
 * (both apps mount ErrorBoundary outside the provider, so a provider crash is
 * caught too). The native window metrics are the fallback.
 *
 * Scrolls, so a long server message at OS font scale 2.0 never pushes the
 * button off screen.
 */
export function FullScreenMessage({
  icon,
  title,
  body,
  children,
  footnote,
  testID,
}: FullScreenMessageProps) {
  const ds = useDesignSystem();
  const insets = useContext(SafeAreaInsetsContext) ?? initialWindowMetrics?.insets ?? NO_INSETS;
  const circle = ds.sizes.iconXl * 2.5;

  return (
    <ScrollView
      testID={testID}
      style={{ flex: 1, backgroundColor: ds.colors.background }}
      contentContainerStyle={{
        flexGrow: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: ds.sizes.sectionGap,
        paddingHorizontal: ds.sizes.screenPadding,
        paddingTop: insets.top + ds.sizes.sectionGap * 2,
        paddingBottom: insets.bottom + ds.sizes.sectionGap * 2,
      }}
    >
      <View
        style={{
          width: circle,
          height: circle,
          borderRadius: circle / 2,
          backgroundColor: ds.colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons
          name={icon}
          size={ds.sizes.iconXl * 1.3}
          color={ds.colors['primary-foreground']}
          accessibilityElementsHidden
          importantForAccessibility="no"
        />
      </View>
      <Heading level={1}>{title}</Heading>
      <Text variant="body" tone="muted" style={{ textAlign: 'center' }}>
        {body}
      </Text>
      {children ? <View style={{ alignSelf: 'stretch', gap: 12 }}>{children}</View> : null}
      {footnote}
    </ScrollView>
  );
}
