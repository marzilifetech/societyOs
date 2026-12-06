import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { STATE_COPY } from '@marzi/ui-core';
import {
  Banner,
  EmptyState,
  ErrorState,
  Screen,
  ScreenHeader,
  SegmentedControl,
  Skeleton,
  useDesignSystem,
} from '@marzi/ui-native';

import { BirthdaysCard } from '../../src/components/notices/BirthdaysCard';
import { NoticeCard } from '../../src/components/notices/NoticeCard';
import { PollCard } from '../../src/components/notices/PollCard';
import { api } from '../../src/lib/api';
import { upcomingBirthdays } from '../../src/lib/birthdays';
import { todayBirthdays, type Birthday, type Notice, type Poll } from '../../src/lib/notice-board';

type Tab = 'notices' | 'polls';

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
      <Skeleton width="70%" height={ds.sizes.iconMd} />
      <Skeleton width="95%" height={ds.sizes.iconSm} />
      <Skeleton width="40%" height={ds.sizes.iconSm} />
    </View>
  );
}

/**
 * The Notice board: the society's notices (pinned first), its open polls, and
 * neighbours' birthdays. `?tab=polls` opens on the polls, as a poll's push
 * notification does.
 */
export default function NoticeBoardScreen() {
  const ds = useDesignSystem();
  const { tab: tabParam } = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(tabParam === 'polls' ? 'polls' : 'notices');
  useEffect(() => {
    if (tabParam === 'polls' || tabParam === 'notices') setTab(tabParam);
  }, [tabParam]);

  const notices = useQuery({
    queryKey: ['notices'],
    queryFn: () => api.get<Notice[]>('/notices'),
    enabled: tab === 'notices',
  });
  const polls = useQuery({
    queryKey: ['polls'],
    queryFn: () => api.get<Poll[]>('/notices/polls'),
    enabled: tab === 'polls',
  });
  // Birthdays are a nicety: when they fail, the board simply leaves them out.
  const birthdays = useQuery({
    queryKey: ['birthdays'],
    queryFn: () => api.get<Birthday[]>('/residents/birthdays'),
    retry: false,
  });

  const current = tab === 'notices' ? notices : polls;
  const header = (
    <ScreenHeader
      variant="large"
      title="Notice board"
      subtitle="News, polls and birthdays in your society."
    />
  );
  const switcher = (
    <SegmentedControl
      accessibilityLabel="Show"
      options={[
        { value: 'notices', label: 'Notices' },
        { value: 'polls', label: 'Polls' },
      ]}
      value={tab}
      onChange={setTab}
    />
  );

  let body: ReactNode;
  if (current.isPending) {
    body = (
      <>
        <CardSkeleton />
        <CardSkeleton />
      </>
    );
  } else if (current.isError && !current.data) {
    // A failed load must never read as "no notices".
    body = <ErrorState onRetry={() => void current.refetch()} />;
  } else if (tab === 'notices') {
    const list = Array.isArray(notices.data) ? notices.data : [];
    const all = Array.isArray(birthdays.data) ? birthdays.data : [];
    const today = todayBirthdays(all);
    const shown = (today.length > 0 ? today : upcomingBirthdays(all)).slice(0, 3);
    body =
      list.length === 0 ? (
        <EmptyState
          icon="megaphone-outline"
          title="No notices yet"
          body="New notices from the society will appear here."
        />
      ) : (
        <>
          {list.map((n) => (
            <NoticeCard key={n.id} notice={n} onPress={() => router.push(`/notices/${n.id}`)} />
          ))}
          {shown.length > 0 ? (
            <View style={{ marginTop: ds.sizes.sectionGap }}>
              <BirthdaysCard
                birthdays={shown}
                today={today.length > 0}
                onSeeAll={() => router.push('/notices/birthdays')}
              />
            </View>
          ) : null}
        </>
      );
  } else {
    const list = Array.isArray(polls.data) ? polls.data : [];
    body =
      list.length === 0 ? (
        <EmptyState
          icon="stats-chart-outline"
          title="No open polls"
          body="The committee posts a poll when there is a decision to make together."
        />
      ) : (
        list.map((p) => <PollCard key={p.id} poll={p} />)
      );
  }

  return (
    <Screen
      header={header}
      onRefresh={() => void current.refetch()}
      refreshing={current.isRefetching}
    >
      {switcher}
      {current.isError && current.data ? (
        <Banner
          tone="warning"
          title={STATE_COPY.stale}
          action={{ label: STATE_COPY.retry, onPress: () => void current.refetch() }}
        />
      ) : null}
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  skeleton: { borderRadius: 16, borderWidth: 1, gap: 10 },
});
