import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';

import { STATE_COPY, plural } from '@marzi/ui-core';
import {
  Banner,
  Button,
  EmptyState,
  ErrorState,
  Screen,
  ScreenHeader,
  Skeleton,
  useDesignSystem,
} from '@marzi/ui-native';

import { VisitorCard, type VisitorRow } from '../../src/components/visitors/VisitorCard';
import { useRefreshOnFocus } from '../../src/hooks/useRefreshOnFocus';
import { api } from '../../src/lib/api';
import { canDecideVisitor, sortVisitors, visitorHref } from '../../src/utils/visitor';

const invite = () => router.push('/visitor/new');

function CardSkeleton() {
  const ds = useDesignSystem();
  return (
    <View
      style={[
        styles.skeleton,
        {
          padding: ds.sizes.cardPaddingLg,
          backgroundColor: ds.colors.card,
          borderColor: ds.colors['card-border'],
        },
      ]}
    >
      <Skeleton width="55%" height={ds.sizes.iconMd} />
      <Skeleton width="80%" height={ds.sizes.iconSm} />
      <Skeleton width="35%" height={ds.sizes.iconSm} />
    </View>
  );
}

/**
 * The household's visitors: anyone the gate is holding for a decision first,
 * then every pass, newest first. A tap opens the decision or the pass.
 */
export default function VisitorsTab() {
  const ds = useDesignSystem();
  const query = useQuery({
    queryKey: ['my-visitors'],
    queryFn: () => api.get<VisitorRow[]>('/visitors/my'),
  });
  useRefreshOnFocus(query.refetch);

  const visitors = sortVisitors(Array.isArray(query.data) ? query.data : []);
  const waiting = visitors.filter(canDecideVisitor).length;

  const header = (
    <ScreenHeader
      variant="large"
      title="Visitors"
      subtitle="Invite guests, and answer the gate when someone arrives."
      actions={
        <Button size="sm" onPress={invite} accessibilityLabel="Invite a visitor">
          Invite
        </Button>
      }
    />
  );

  if (query.isPending) {
    return (
      <Screen header={header}>
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton />
      </Screen>
    );
  }

  // A failed load must never read as "no visitors".
  if (query.isError && !query.data) {
    return (
      <Screen header={header}>
        <ErrorState onRetry={() => void query.refetch()} />
      </Screen>
    );
  }

  return (
    <Screen header={header} scroll={false} padded={false}>
      <FlatList
        data={visitors}
        keyExtractor={(v) => v.id}
        renderItem={({ item }) => (
          <VisitorCard visitor={item} onPress={() => router.push(visitorHref(item))} />
        )}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={7}
        contentContainerStyle={{ padding: ds.sizes.screenPadding, gap: ds.sizes.sectionGap }}
        ListHeaderComponent={
          query.isError || waiting > 0 ? (
            <View style={{ gap: ds.sizes.sectionGap }}>
              {query.isError ? (
                <Banner
                  tone="warning"
                  title={STATE_COPY.stale}
                  action={{ label: STATE_COPY.retry, onPress: () => void query.refetch() }}
                />
              ) : null}
              {waiting > 0 ? (
                <Banner
                  tone="progress"
                  title={`${plural(waiting, 'visitor')} at the gate`}
                  body="Tap a highlighted visitor below to let them in or turn them away."
                />
              ) : null}
            </View>
          ) : null
        }
        ListEmptyComponent={
          <EmptyState
            icon="people-outline"
            title="No visitors yet"
            body="Invite a guest and they get a gate pass code to show at the gate."
            action={{ label: 'Invite a visitor', onPress: invite }}
          />
        }
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching}
            onRefresh={() => void query.refetch()}
            tintColor={ds.colors['primary-ink']}
            colors={[ds.colors['primary-ink']]}
          />
        }
        showsVerticalScrollIndicator={false}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  skeleton: { borderRadius: 16, borderWidth: 1, gap: 10 },
});
