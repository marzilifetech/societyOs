import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { FlatList, Linking, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import type { StatusTone } from '@marzi/ui-core';
import {
  Badge,
  Card,
  ChipGroup,
  EmptyState,
  Skeleton,
  StatusChip,
  Tappable,
  Text,
  TextLink,
  useDesignSystem,
} from '@marzi/ui-native';

import { noticeAuthor, swallow, type NoticeAuthorFields } from '@societyos/mobile-core';

import { ErrorCard } from '../../src/components/ErrorCard';
import { AppHeader } from '../../src/components/ui/AppHeader';
import { api } from '../../src/lib/api';

type Category = 'POLICY' | 'SAFETY' | 'SCHEDULE' | 'WELFARE';

type Notice = NoticeAuthorFields & {
  id: string;
  title: string;
  body: string;
  category: Category;
  publishedAt: string | null;
  createdAt?: string;
  pinnedUntil?: string | null;
  attachments?: { url: string; name: string }[];
};

const CATEGORIES: Record<Category, { label: string; tone: StatusTone }> = {
  SAFETY: { label: 'Safety', tone: 'danger' },
  POLICY: { label: 'Policy', tone: 'info' },
  SCHEDULE: { label: 'Schedule', tone: 'warning' },
  WELFARE: { label: 'Welfare', tone: 'success' },
};

type Filter = 'ALL' | Category;

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  ...(Object.keys(CATEGORIES) as Category[]).map((c) => ({
    value: c as Filter,
    label: CATEGORIES[c].label,
  })),
];

function formatDay(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

export default function NoticesScreen() {
  const ds = useDesignSystem();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [expanded, setExpanded] = useState<string | null>(null);

  // A failed load used to be swallowed into an empty list, so a guard opening
  // an urgent broadcast offline saw "No notices" with no way to retry.
  const { data, isLoading, isError, error, refetch, isRefetching } = useQuery({
    queryKey: ['notices'],
    queryFn: () => api.get<Notice[]>('/staff/community/notices'),
  });

  const shown = (data ?? []).filter((n) => filter === 'ALL' || n.category === filter);
  const filterLabel = filter === 'ALL' ? '' : `${CATEGORIES[filter].label.toLowerCase()} `;

  let body;
  if (isError && !data) {
    body = (
      <ErrorCard
        message="Notices couldn’t be loaded."
        detail={error instanceof Error ? error.message : undefined}
        onRetry={() => void refetch()}
      />
    );
  } else if (isLoading) {
    body = (
      <View style={[styles.gap, { padding: ds.sizes.screenPadding }]}>
        <Skeleton height={120} radius={radiusRoles.card} />
        <Skeleton height={120} radius={radiusRoles.card} />
      </View>
    );
  } else {
    body = (
      <FlatList
        data={shown}
        keyExtractor={(n) => n.id}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={7}
        contentContainerStyle={[styles.list, { padding: ds.sizes.screenPadding }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
            tintColor={ds.colors['primary-ink']}
            colors={[ds.colors['primary-ink']]}
          />
        }
        ListHeaderComponent={
          <ChipGroup<Filter>
            accessibilityLabel="Show notices about"
            options={FILTERS}
            value={[filter]}
            onChange={(next) => setFilter(next[0] ?? 'ALL')}
          />
        }
        ListEmptyComponent={
          <Card padding="none">
            <EmptyState
              icon="megaphone-outline"
              title={`No ${filterLabel}notices`}
              body="Notices from the society office show here."
            />
          </Card>
        }
        renderItem={({ item }) => (
          <NoticeCard
            notice={item}
            expanded={expanded === item.id}
            onToggle={() => setExpanded(expanded === item.id ? null : item.id)}
          />
        )}
      />
    );
  }

  return (
    <SafeAreaView
      testID="staff-notices"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <AppHeader title="Notices" />
      {body}
    </SafeAreaView>
  );
}

function NoticeCard({
  notice,
  expanded,
  onToggle,
}: {
  notice: Notice;
  expanded: boolean;
  onToggle: () => void;
}) {
  const ds = useDesignSystem();
  const pinned = !!notice.pinnedUntil && new Date(notice.pinnedUntil).getTime() > Date.now();
  const category = CATEGORIES[notice.category];
  const attachments = notice.attachments ?? [];
  return (
    <Card padding="none">
      <Tappable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel={`${notice.title}${pinned ? ', pinned' : ''}`}
        accessibilityHint={expanded ? 'Shows less' : 'Shows the whole notice'}
        accessibilityState={{ expanded }}
        style={[styles.notice, { padding: ds.sizes.cardPadding }]}
        pressedStyle={{ backgroundColor: ds.colors.muted }}
      >
        <View style={styles.meta}>
          <View style={styles.badges}>
            {category ? (
              <StatusChip tone={category.tone}>{category.label}</StatusChip>
            ) : (
              <StatusChip tone="neutral">{notice.category}</StatusChip>
            )}
            {pinned ? <Badge tone="warning">Pinned</Badge> : null}
          </View>
          <Text variant="caption" tone="muted">
            {formatDay(notice.publishedAt ?? notice.createdAt)}
          </Text>
        </View>
        <Text variant="headline">{notice.title}</Text>
        <Text variant="caption" tone="muted">
          {`Posted by ${noticeAuthor(notice)}`}
        </Text>
        <Text variant="body" numberOfLines={expanded ? undefined : 2}>
          {notice.body}
        </Text>
      </Tappable>
      {expanded && attachments.length > 0 ? (
        <View
          style={[
            styles.attachments,
            { paddingHorizontal: ds.sizes.cardPadding, paddingBottom: ds.sizes.cardPadding },
          ]}
        >
          <Text variant="overline" tone="muted">
            Attachments
          </Text>
          {attachments.map((a) => (
            <View key={a.url} style={styles.attachment}>
              <Ionicons name="attach" size={18} color={ds.colors['muted-foreground']} />
              <TextLink onPress={() => void swallow(() => Linking.openURL(a.url))}>
                {a.name}
              </TextLink>
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  gap: { gap: 12 },
  list: { gap: 12, flexGrow: 1 },
  notice: { gap: 6 },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  attachments: { gap: 6 },
  attachment: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
