import { Ionicons } from '@expo/vector-icons';
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { Stack, router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, RefreshControl, SectionList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  SegmentedControl,
  Skeleton,
  Text,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { swallow } from '@societyos/mobile-core';

import { ErrorCard } from '../../src/components/ErrorCard';
import { AppHeader } from '../../src/components/ui/AppHeader';
import { api } from '../../src/lib/api';
import { inboxHref, visualForNotification } from '../../src/lib/notification-routes';

const INBOX_KEY = ['notifications', 'inbox'] as const;

type InboxItem = {
  id: string;
  category: string;
  type?: string | null;
  title: string;
  body: string;
  data: Record<string, unknown> | null;
  createdAt: string;
  readAt: string | null;
};

type InboxPage = {
  items: InboxItem[];
  nextCursor: string | null;
};

type Filter = 'all' | 'unread';

const fetchPage = async ({ pageParam }: { pageParam?: string }): Promise<InboxPage> => {
  const qs = pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : '';
  return api.get<InboxPage>(`/notifications${qs}`);
};

function timeAgo(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (ms < 60_000) return 'just now';
  const mins = Math.floor(ms / 60_000);
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? '' : 's'} ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

// ── Date sections: Today / Yesterday / This week / Earlier ──────────────────

const SECTION_ORDER = ['today', 'yesterday', 'thisWeek', 'earlier'] as const;
type SectionKey = (typeof SECTION_ORDER)[number];

function sectionKeyFor(iso: string): SectionKey {
  const t = new Date(iso).getTime();
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (t >= startOfToday) return 'today';
  if (t >= startOfToday - 86_400_000) return 'yesterday';
  if (t >= startOfToday - 6 * 86_400_000) return 'thisWeek';
  return 'earlier';
}

type InboxSection = { key: SectionKey; data: InboxItem[] };

function buildSections(items: InboxItem[]): InboxSection[] {
  const buckets = new Map<SectionKey, InboxItem[]>();
  for (const item of items) {
    const key = sectionKeyFor(item.createdAt);
    buckets.set(key, [...(buckets.get(key) ?? []), item]);
  }
  return SECTION_ORDER.filter((k) => buckets.has(k)).map((k) => ({
    key: k,
    data: buckets.get(k) ?? [],
  }));
}

export default function StaffNotificationsInbox() {
  const { t } = useTranslation();
  const ds = useDesignSystem();
  const qc = useQueryClient();
  const toast = useToast();
  const [filter, setFilter] = useState<Filter>('all');

  const sectionLabels: Record<SectionKey, string> = {
    today: t('notifications.inbox.today', 'Today'),
    yesterday: t('notifications.inbox.yesterday', 'Yesterday'),
    thisWeek: t('notifications.inbox.thisWeek', 'This week'),
    earlier: t('notifications.inbox.earlier', 'Earlier'),
  };

  // Clear the app-icon badge when the inbox gains focus: the badge is the
  // backend's unread count, and opening the inbox acknowledges it. Best
  // effort: a badge that stays is not worth interrupting anyone for.
  useFocusEffect(
    useCallback(() => {
      void swallow(() => Notifications.setBadgeCountAsync(0));
    }, []),
  );

  const {
    data,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: INBOX_KEY,
    queryFn: fetchPage,
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

  // Optimistic per-item mark-read: write the cache at once, roll back on
  // error, and reconcile the unread badge count afterwards.
  const markRead = useMutation({
    mutationFn: (id: string) => api.patch(`/notifications/${id}/read`, {}),
    onMutate: async (id: string) => {
      await qc.cancelQueries({ queryKey: INBOX_KEY });
      const previous = qc.getQueryData<InfiniteData<InboxPage>>(INBOX_KEY);
      qc.setQueryData<InfiniteData<InboxPage>>(INBOX_KEY, (old) =>
        old
          ? {
              ...old,
              pages: old.pages.map((p) => ({
                ...p,
                items: p.items.map((it) =>
                  it.id === id && !it.readAt ? { ...it, readAt: new Date().toISOString() } : it,
                ),
              })),
            }
          : old,
      );
      return { previous };
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.previous) qc.setQueryData(INBOX_KEY, ctx.previous);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
    },
  });

  const markAllRead = useMutation({
    mutationFn: () => api.patch('/notifications/read-all', {}),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: INBOX_KEY });
      void qc.invalidateQueries({ queryKey: ['notifications', 'unread-count'] });
    },
    // This used to fail without a word, leaving every row unread.
    onError: (err) =>
      toast.show({
        message: `Couldn’t mark them read. ${err instanceof Error ? err.message : ''}`.trim(),
        tone: 'danger',
      }),
  });

  const items = useMemo(() => data?.pages.flatMap((p) => p.items) ?? [], [data]);
  const unreadCount = items.filter((it) => !it.readAt).length;
  const sections = useMemo(
    () => buildSections(filter === 'unread' ? items.filter((it) => !it.readAt) : items),
    [items, filter],
  );

  const handlePress = useCallback(
    (item: InboxItem) => {
      if (!item.readAt) markRead.mutate(item.id);
      // The shared table: the same place a lockscreen tap goes.
      router.push(inboxHref(item) as never);
    },
    [markRead],
  );

  let body;
  if (isLoading) {
    body = (
      <View style={[styles.gap, { padding: ds.sizes.screenPadding }]}>
        <Skeleton height={80} radius={radiusRoles.card} />
        <Skeleton height={80} radius={radiusRoles.card} />
        <Skeleton height={80} radius={radiusRoles.card} />
      </View>
    );
  } else if (isError) {
    body = (
      <ErrorCard
        message={t('common.errorLoading', 'Your notifications couldn’t be loaded.')}
        detail={error instanceof Error ? error.message : undefined}
        onRetry={() => void refetch()}
      />
    );
  } else {
    body = (
      <SectionList
        sections={sections}
        keyExtractor={(it) => it.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={[styles.list, { padding: ds.sizes.screenPadding }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching && !isFetchingNextPage}
            onRefresh={() => void refetch()}
            tintColor={ds.colors['primary-ink']}
            colors={[ds.colors['primary-ink']]}
          />
        }
        ListEmptyComponent={
          <Card padding="none">
            <EmptyState
              icon="checkmark-done"
              title={t('notifications.inbox.emptyTitle', 'You’re all caught up')}
              body={
                filter === 'unread'
                  ? t('notifications.inbox.emptyUnread', 'No unread notifications right now.')
                  : t('notifications.inbox.emptyBody', 'New alerts will appear here.')
              }
            />
          </Card>
        }
        onEndReached={() => {
          if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
        }}
        onEndReachedThreshold={0.4}
        ListFooterComponent={
          isFetchingNextPage ? <Skeleton height={80} radius={radiusRoles.card} /> : null
        }
        renderSectionHeader={({ section }) => (
          <Text variant="overline" tone="muted" accessibilityRole="header" style={styles.section}>
            {sectionLabels[section.key]}
          </Text>
        )}
        renderItem={({ item }) => <InboxRow item={item} onPress={() => handlePress(item)} />}
      />
    );
  }

  return (
    <SafeAreaView
      testID="staff-notifications"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader
        title={t('notifications.inbox.title', 'Notifications')}
        subtitle={unreadCount > 0 ? `${unreadCount} unread` : undefined}
        right={
          unreadCount > 0 ? (
            <Button
              tone="inverse"
              size="sm"
              icon="checkmark-done"
              loading={markAllRead.isPending}
              disabled={markAllRead.isPending}
              accessibilityLabel={t('notifications.inbox.markAllRead', 'Mark all read')}
              onPress={() => markAllRead.mutate()}
            >
              {t('notifications.inbox.markAllShort', 'All read')}
            </Button>
          ) : null
        }
      />
      <View style={{ paddingHorizontal: ds.sizes.screenPadding, paddingTop: ds.sizes.sectionGap }}>
        <SegmentedControl<Filter>
          accessibilityLabel={t('notifications.inbox.show', 'Show')}
          options={[
            { value: 'all', label: t('notifications.inbox.filterAll', 'All') },
            { value: 'unread', label: t('notifications.inbox.filterUnread', 'Unread') },
          ]}
          value={filter}
          onChange={setFilter}
        />
      </View>
      {body}
    </SafeAreaView>
  );
}

function InboxRow({ item, onPress }: { item: InboxItem; onPress: () => void }) {
  const ds = useDesignSystem();
  const imageUrl = typeof item.data?.imageUrl === 'string' ? item.data.imageUrl : null;
  const visual = visualForNotification(item.type);
  const tone = ds.tones[visual.tone];
  const unread = !item.readAt;
  const when = timeAgo(item.createdAt);
  return (
    <Card
      onPress={onPress}
      variant={unread ? 'elevated' : 'flat'}
      accessibilityLabel={`${unread ? 'Unread. ' : ''}${item.title}. ${item.body}. ${when}.`}
    >
      <View style={styles.row}>
        {imageUrl ? (
          <Image
            source={{ uri: imageUrl }}
            style={[styles.avatar, { backgroundColor: ds.colors.muted }]}
            accessibilityIgnoresInvertColors
          />
        ) : (
          <View style={[styles.avatar, { backgroundColor: tone.surface }]}>
            <Ionicons name={visual.icon} size={20} color={tone.ink} />
          </View>
        )}
        <View style={styles.flex1}>
          <View style={styles.titleRow}>
            <Text variant="bodyStrong" numberOfLines={1} style={styles.flex1}>
              {item.title}
            </Text>
            {unread ? <Badge tone="primary">New</Badge> : null}
          </View>
          <Text variant="body" tone="muted" numberOfLines={2}>
            {item.body}
          </Text>
          <Text variant="caption" tone="muted">
            {when}
          </Text>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex1: { flex: 1 },
  gap: { gap: 12 },
  list: { gap: 10, flexGrow: 1 },
  section: { paddingTop: 8 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: radiusRoles.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
