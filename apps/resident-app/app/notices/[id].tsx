import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { formatWhen } from '@marzi/ui-core';
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  Screen,
  ScreenHeader,
  Skeleton,
  Stack,
  Text,
  useDesignSystem,
} from '@marzi/ui-native';

import { noticeAuthor } from '@societyos/mobile-core';

import { api } from '../../src/lib/api';
import { noticeIcon, type Notice } from '../../src/lib/notice-board';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

const toBoard = () => router.replace('/(tabs)/notices');
const back = () => (router.canGoBack() ? router.back() : toBoard());
const isNotFound = (e: unknown) => (e as { status?: number } | null)?.status === 404;

/**
 * One notice: what it says, who posted it and when. It opens at once with
 * what the board already loaded. The voting and attachment sections that
 * were here could never show — a notice has neither; polls are voted on
 * from the board.
 */
export default function NoticeDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const ds = useDesignSystem();

  const query = useQuery({
    queryKey: ['notice', id],
    queryFn: () => api.get<Notice>(`/notices/${id}`),
    enabled: !!id,
    placeholderData: () => qc.getQueryData<Notice[]>(['notices'])?.find((n) => n.id === id),
  });
  const notice = query.data;

  let body;
  if (notice) {
    const at = notice.publishedAt ?? notice.createdAt;
    const byline = [`Posted by ${noticeAuthor(notice)}`, at ? formatWhen(new Date(at)) : null]
      .filter(Boolean)
      .join(' · ');
    const pinned = notice.isPinned === true;
    body = (
      <Card padding="lg">
        <Stack gap="md">
          <View style={styles.top}>
            <View
              style={[
                styles.icon,
                {
                  width: ds.sizes.touchTarget,
                  height: ds.sizes.touchTarget,
                  backgroundColor: pinned ? ds.tones.warning.surface : ds.colors.band,
                },
              ]}
            >
              <Ionicons
                name={(pinned ? 'pin-outline' : noticeIcon(notice.category)) as IoniconName}
                size={ds.sizes.iconMd}
                color={pinned ? ds.tones.warning.ink : ds.colors['primary-ink']}
                accessibilityElementsHidden
                importantForAccessibility="no"
              />
            </View>
            {pinned ? <Badge tone="warning">Pinned</Badge> : null}
          </View>
          <Text variant="title2" accessibilityRole="header">
            {notice.title}
          </Text>
          <Text variant="caption" tone="muted">
            {byline}
          </Text>
          {notice.body ? (
            <Text variant="body" selectable>
              {notice.body}
            </Text>
          ) : null}
        </Stack>
      </Card>
    );
  } else if (query.isPending) {
    body = <Skeleton height={240} radius={radiusRoles.card} />;
  } else if (isNotFound(query.error)) {
    body = (
      <EmptyState
        icon="document-outline"
        title="This notice is no longer up"
        body="It may have expired, or the office may have taken it down."
        action={{ label: 'See all notices', onPress: toBoard }}
      />
    );
  } else {
    body = (
      <ErrorState
        body="This notice could not be loaded. Please try again."
        onRetry={() => void query.refetch()}
      />
    );
  }

  return (
    <Screen
      header={<ScreenHeader variant="large" title="Notice" onBack={back} />}
      onRefresh={notice ? () => void query.refetch() : undefined}
      refreshing={query.isRefetching && !query.isPlaceholderData}
    >
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { borderRadius: radiusRoles.pill, alignItems: 'center', justifyContent: 'center' },
});
