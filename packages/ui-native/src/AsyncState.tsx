import { ActivityIndicator, View } from 'react-native';

import { STATE_COPY, type AsyncStateProps } from '@marzi/ui-core';

import { Banner } from './Banner';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { Text } from './Text';
import { useDesignSystem } from './useTokens';

/**
 * Renders the right thing for a data-backed screen's state (resolve it with
 * ui-core's `resolveAsyncState`). A failed load is never shown as an empty
 * list, and a failed refresh keeps the last good data on screen.
 */
export function AsyncState({ state, children, loading, empty, onRetry, testID }: AsyncStateProps) {
  const ds = useDesignSystem();
  switch (state) {
    case 'loading':
      return (
        <View
          testID={testID}
          accessibilityLabel={STATE_COPY.loading}
          accessibilityLiveRegion="polite"
        >
          {loading ?? (
            <View style={{ alignItems: 'center', gap: 8, paddingVertical: ds.sizes.bandPaddingY }}>
              <ActivityIndicator color={ds.colors['primary-ink']} />
              <Text variant="caption" tone="muted">
                {STATE_COPY.loading}
              </Text>
            </View>
          )}
        </View>
      );
    case 'error':
      return <ErrorState testID={testID} onRetry={onRetry} />;
    case 'offline':
      return <ErrorState testID={testID} offline onRetry={onRetry} />;
    case 'empty':
      return <EmptyState testID={testID} {...empty} />;
    case 'stale':
      return (
        <View testID={testID} style={{ gap: ds.sizes.sectionGap }}>
          <Banner
            tone="warning"
            title={STATE_COPY.stale}
            action={onRetry ? { label: STATE_COPY.retry, onPress: onRetry } : undefined}
          />
          {children}
        </View>
      );
    default:
      return <>{children}</>;
  }
}
