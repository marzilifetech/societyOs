import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { RefreshControl, SectionList, StyleSheet, View } from 'react-native';

import { STATE_COPY } from '@marzi/ui-core';
import {
  Banner,
  Button,
  EmptyState,
  ErrorState,
  Screen,
  ScreenHeader,
  SegmentedControl,
  Text,
  useDesignSystem,
} from '@marzi/ui-native';

import { InboxRow, InboxRowSkeleton } from '../../src/components/notifications/InboxRow';
import { api } from '../../src/lib/api';
import { hrefForNotification } from '../../src/lib/push';
import {
  buildInboxSections,
  withRead,
  type InboxItem,
  type InboxPage,
} from '../../src/utils/inbox';

const INBOX_KEY = ['notifications', 'inbox'] as const;
const UNREAD_KEY = ['notifications', 'unread-count'] as const;

type Filter = 'all' | 'unread';

const fetchPage = ({ pageParam }: { pageParam?: string }) =>
  api.get<InboxPage>(
    `/notifications${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ''}`,
  );

const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

/**
 * Every notification this resident was sent, newest first and grouped by day,
 * whether or not the push itself reached the phone. A tap marks it read and
 * opens what it is about.
 */
export default function NotificationsInbox() {
  const ds = useDesignSystem();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Filter>('all');

  const query = useInfiniteQuery({
    queryKey: INBOX_KEY,
    queryFn: fetchPage,
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const { refetch } = query;

  // Opening the inbox is the "I've seen it" signal for the app-icon badge.
  // Refetch too: the app-wide 2-minute staleTime would otherwise show the list
  // as it was before the very push that brought the resident here.
  useFocusEffect(
    useCallback(() => {
      Notifications.setBadgeCountAsync(0).catch((err: unknown) =>
        console.warn('[inbox] could not clear the app badge', err),
      );
      void refetch();
    }, [refetch]),
  );

  // Optimistic, so the dot clears at once; rolled back if the server refuses.
  const markRead = useMutation({
    mutationFn: (id: string | null) =>
      id ? api.patch(`/notifications/${id}/read`, {}) : api.patch('/notifications/read-all', {}),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: INBOX_KEY });
      const previous = qc.getQueryData(INBOX_KEY);
      qc.setQueryData(INBOX_KEY, (old: Parameters<typeof withRead>[0]) =>
        withRead(old, id, new Date().toISOString()),
      );
      return { previous };
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.previous) qc.setQueryData(INBOX_KEY, ctx.previous);
    },
    onSettled: (_data, _err, id) => {
      if (id === null) void qc.invalidateQueries({ queryKey: INBOX_KEY });
      void qc.invalidateQueries({ queryKey: UNREAD_KEY });
    },
  });

  const items = useMemo(() => query.data?.pages.flatMap((p) => p.items) ?? [], [query.data]);
  const unreadCount = useMemo(() => items.filter((it) => !it.readAt).length, [items]);
  const sections = useMemo(
    () => buildInboxSections(filter === 'unread' ? items.filter((it) => !it.readAt) : items),
    [items, filter],
  );

  const open = useCallback(
    (item: InboxItem) => {
      if (!item.readAt) markRead.mutate(item.id);
      const href = hrefForNotification(item.type, item.data ?? {});
      // '/notifications' is this screen: there is nothing more specific to open.
      if (href && href !== '/notifications') router.push(href as Href);
    },
    [markRead],
  );

  const header = (
    <ScreenHeader
      variant="large"
      title="Notifications"
      onBack={back}
      actions={
        // Offered only when it would do something; on a read inbox it is a dead control.
        unreadCount > 0 ? (
          <Button
            size="sm"
            tone="ghost"
            onPress={() => markRead.mutate(null)}
            accessibilityLabel={`Mark all ${unreadCount} as read`}
          >
            Mark all read
          </Button>
        ) : undefined
      }
    />
  );

  if (query.isPending) {
    return (
      <Screen header={header}>
        <InboxRowSkeleton />
        <InboxRowSkeleton />
        <InboxRowSkeleton />
      </Screen>
    );
  }
  // A failed first load must never read as "all caught up".
  if (query.isError && !query.data) {
    return (
      <Screen header={header}>
        <ErrorState onRetry={() => void refetch()} />
      </Screen>
    );
  }

  return (
    <Screen header={header} scroll={false} padded={false}>
      <SectionList
        sections={sections}
        keyExtractor={(it) => it.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={[
          styles.list,
          { padding: ds.sizes.screenPadding, gap: ds.sizes.sectionGap / 2 },
        ]}
        ListHeaderComponent={
          <View style={{ gap: ds.sizes.sectionGap, paddingBottom: ds.sizes.sectionGap / 2 }}>
            {query.isError ? (
              <Banner
                tone="warning"
                title={STATE_COPY.stale}
                action={{ label: STATE_COPY.retry, onPress: () => void refetch() }}
              />
            ) : null}
            <SegmentedControl
              accessibilityLabel="Show"
              options={[
                { value: 'all', label: 'All' },
                { value: 'unread', label: unreadCount > 0 ? `Unread (${unreadCount})` : 'Unread' },
              ]}
              value={filter}
              onChange={setFilter}
            />
          </View>
        }
        renderSectionHeader={({ section }) => (
          <Text
            variant="overline"
            tone="muted"
            style={styles.sectionTitle}
            accessibilityRole="header"
          >
            {section.title}
          </Text>
        )}
        renderItem={({ item }) => <InboxRow item={item} onPress={() => open(item)} />}
        ListEmptyComponent={
          <EmptyState
            icon="checkmark-done-outline"
            title="You're all caught up"
            body={
              filter === 'unread'
                ? 'Nothing unread. Everything you were sent is under All.'
                : 'Gate visitors, notices and updates from the office will appear here.'
            }
          />
        }
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
        }}
        onEndReachedThreshold={0.4}
        ListFooterComponent={query.isFetchingNextPage ? <InboxRowSkeleton /> : null}
        refreshControl={
          <RefreshControl
            refreshing={query.isRefetching && !query.isFetchingNextPage}
            onRefresh={() => void refetch()}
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
  list: { flexGrow: 1 },
  sectionTitle: { paddingTop: 12, paddingBottom: 4 },
});
