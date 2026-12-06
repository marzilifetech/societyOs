import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Banner,
  BottomSheet,
  Button,
  Card,
  ChipGroup,
  EmptyState,
  Skeleton,
  Text,
  TextField,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { ErrorCard } from '../../src/components/ErrorCard';
import { type Review, ReviewCard, reviewerName } from '../../src/components/review/ReviewCard';
import { StarStrip } from '../../src/components/review/StarStrip';
import { AppHeader } from '../../src/components/ui/AppHeader';
import { api } from '../../src/lib/api';
import { getUnwrapped } from '../../src/lib/unwrapped-get';

type Filter = 'ALL' | '5' | '4' | '3' | 'LOW';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: '5', label: '5 stars' },
  { value: '4', label: '4 stars' },
  { value: '3', label: '3 stars' },
  { value: 'LOW', label: '1–2 stars' },
];

const MIN_REASON = 5;

/** GET /staff/reviews, after the envelope is unwrapped. */
type ReviewsPage = {
  items: Review[];
  total: number;
  page: number;
  pageSize: number;
  avgRating: number;
};

const starsOf = (r: Review) => r.stars ?? r.rating ?? 0;

function matches(r: Review, filter: Filter) {
  if (filter === 'ALL') return true;
  if (filter === 'LOW') return starsOf(r) <= 2;
  return starsOf(r) === Number(filter);
}

export default function ReviewsScreen() {
  const ds = useDesignSystem();
  const qc = useQueryClient();
  const toast = useToast();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [reportFor, setReportFor] = useState<Review | null>(null);
  const [reason, setReason] = useState('');

  const reviews = useInfiniteQuery({
    queryKey: ['my-reviews'],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => getUnwrapped<ReviewsPage>(`/staff/reviews?page=${pageParam}`),
    getNextPageParam: (last) =>
      last.page * last.pageSize < last.total ? last.page + 1 : undefined,
    // New reviews arrive while the screen is open. This replaced a hand-rolled
    // 30-second poll whose failures went into an empty catch.
    refetchInterval: 60_000,
  });

  const closeReport = () => {
    setReportFor(null);
    setReason('');
    report.reset();
  };

  const report = useMutation({
    mutationFn: ({ id, why }: { id: string; why: string }) =>
      api.post(`/staff/reviews/${id}/flag`, { reason: why }),
    onSuccess: () => {
      closeReport();
      toast.show({ message: 'Reported. The admin will look at it.', tone: 'success' });
      void qc.invalidateQueries({ queryKey: ['my-reviews'] });
    },
  });

  const all = reviews.data?.pages.flatMap((p) => (Array.isArray(p.items) ? p.items : [])) ?? [];
  const first = reviews.data?.pages[0];
  const total = first?.total ?? 0;
  const avg = first?.avgRating ?? 0;
  const shown = all.filter((r) => matches(r, filter));

  let body;
  if (reviews.isLoading) {
    body = (
      <View style={[styles.gap, { padding: ds.sizes.screenPadding }]}>
        <Skeleton height={96} radius={radiusRoles.card} />
        <Skeleton height={120} radius={radiusRoles.card} />
        <Skeleton height={120} radius={radiusRoles.card} />
      </View>
    );
  } else if (reviews.isError) {
    body = (
      <ErrorCard
        message="Your reviews couldn’t be loaded."
        detail={reviews.error instanceof Error ? reviews.error.message : undefined}
        onRetry={() => void reviews.refetch()}
      />
    );
  } else {
    body = (
      <FlatList
        data={shown}
        keyExtractor={(r) => r.id}
        initialNumToRender={10}
        maxToRenderPerBatch={10}
        windowSize={7}
        contentContainerStyle={[styles.list, { padding: ds.sizes.screenPadding }]}
        refreshControl={
          <RefreshControl
            refreshing={reviews.isRefetching && !reviews.isFetchingNextPage}
            onRefresh={() => void reviews.refetch()}
            tintColor={ds.colors['primary-ink']}
            colors={[ds.colors['primary-ink']]}
          />
        }
        onEndReached={() => {
          if (reviews.hasNextPage && !reviews.isFetchingNextPage) void reviews.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={
          total > 0 ? (
            <View style={styles.gap}>
              <Card>
                <View
                  style={styles.summary}
                  accessible
                  accessibilityLabel={`Average ${avg.toFixed(1)} out of 5, from ${total} review${total === 1 ? '' : 's'}`}
                >
                  <Text variant="display">{avg.toFixed(1)}</Text>
                  <View style={styles.summaryText}>
                    <StarStrip value={avg} size={20} />
                    <Text variant="caption" tone="muted">
                      {total} review{total === 1 ? '' : 's'}
                    </Text>
                  </View>
                </View>
              </Card>
              <ChipGroup<Filter>
                accessibilityLabel="Show reviews with"
                options={FILTERS}
                value={[filter]}
                onChange={(next) => setFilter(next[0] ?? 'ALL')}
              />
            </View>
          ) : null
        }
        ListEmptyComponent={
          <Card padding="none">
            {total === 0 ? (
              <EmptyState
                icon="star-outline"
                title="No reviews yet"
                body="Residents can rate your work once a task is done."
              />
            ) : (
              <EmptyState icon="filter-outline" title="No reviews with this rating" />
            )}
          </Card>
        }
        ListFooterComponent={
          reviews.isFetchingNextPage ? <Skeleton height={120} radius={radiusRoles.card} /> : null
        }
        renderItem={({ item }) => <ReviewCard review={item} onReport={() => setReportFor(item)} />}
      />
    );
  }

  const ready = reason.trim().length >= MIN_REASON;
  const failure = report.error;

  return (
    <SafeAreaView
      testID="staff-reviews"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <AppHeader
        title="My reviews"
        right={
          <Button
            tone="inverse"
            size="sm"
            icon="trending-up"
            accessibilityLabel="See your performance"
            onPress={() => router.push('/reviews/performance')}
          >
            Performance
          </Button>
        }
      />
      {body}
      <BottomSheet
        testID="report-sheet"
        visible={reportFor !== null}
        title="Report this review"
        onClose={closeReport}
      >
        <View style={styles.gap}>
          <Text variant="body" tone="muted">
            {reportFor
              ? `The admin reads every report and can remove a review from ${reviewerName(reportFor)} that is unfair or not about your work.`
              : ''}
          </Text>
          <TextField
            label="What is wrong with it?"
            value={reason}
            onChangeText={setReason}
            hint="At least 5 letters."
            maxLength={300}
            multiline
            lines={3}
          />
          {failure ? (
            <Banner
              tone="danger"
              title="Report not sent"
              body={
                failure instanceof Error && failure.message ? failure.message : 'Please try again.'
              }
            />
          ) : null}
          <Button
            fullWidth
            size="lg"
            icon="flag"
            disabled={!ready || report.isPending}
            loading={report.isPending}
            onPress={() => reportFor && report.mutate({ id: reportFor.id, why: reason.trim() })}
          >
            Send report
          </Button>
        </View>
      </BottomSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  gap: { gap: 12 },
  list: { gap: 12, flexGrow: 1 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  summaryText: { gap: 4 },
});
