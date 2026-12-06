import type { UseQueryResult } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import { Skeleton, useDesignSystem } from '@marzi/ui-native';

import { ErrorCard } from './ErrorCard';
import { AppHeader } from './ui/AppHeader';

/**
 * A detail screen's three states — loading, failed, loaded — in one place.
 *
 * Eight screens guarded with `if (isLoading || !data) return <Spinner />`.
 * When the request FAILED, `data` stayed undefined and the spinner ran
 * forever: no message, no retry, only the back button. This renders the
 * error with its reason and a retry instead. Loading is a skeleton in the
 * shape of a detail screen, announced as "Loading".
 */
export function QueryScreen<T>({
  query,
  title,
  children,
}: {
  query: Pick<UseQueryResult<T>, 'data' | 'isError' | 'error' | 'refetch' | 'isRefetching'>;
  title: string;
  children: (data: T) => ReactNode;
}) {
  const ds = useDesignSystem();
  if (query.data !== undefined && query.data !== null) return <>{children(query.data)}</>;

  return (
    <SafeAreaView
      testID="query-screen"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader title={title} />
      {query.isError ? (
        <ErrorCard
          message="This couldn’t be loaded."
          detail={query.error instanceof Error ? query.error.message : undefined}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <View
          accessible
          accessibilityLabel="Loading"
          accessibilityRole="progressbar"
          style={[styles.gap, { padding: ds.sizes.screenPadding }]}
        >
          <Skeleton height={120} radius={radiusRoles.card} />
          <Skeleton height={80} radius={radiusRoles.card} />
          <Skeleton height={160} radius={radiusRoles.card} />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  gap: { gap: 12 },
});
