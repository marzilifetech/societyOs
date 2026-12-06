import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Screen,
  ScreenHeader,
  Skeleton,
  Stack,
  StatusChip,
  Text,
  TextField,
  useToast,
} from '@marzi/ui-native';

import { RatingHint, StarPicker } from '../../src/components/common/StarPicker';
import { Stars, ratingWords } from '../../src/components/common/Stars';
import {
  canCancel,
  cleaningLabel,
  cleaningStatus,
  HOUSEKEEPING_KEY,
  isUpcoming,
  ratingOf,
  whenLabel,
  type HousekeepingRequest,
} from '../../src/components/housekeeping/housekeeping';
import { api } from '../../src/lib/api';

const back = () => (router.canGoBack() ? router.back() : router.replace('/'));
const book = () => router.push('/housekeeping/new');
const PAST_SHOWN = 10;

const byTime = (a: HousekeepingRequest, b: HousekeepingRequest) =>
  new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime();

/**
 * Cleanings for the flat: what is coming up, then what is done. One can be
 * cancelled until someone is on the way — the server refuses after that —
 * and a finished one rated, which the server has always taken and nothing
 * offered.
 */
export default function HousekeepingScreen() {
  const qc = useQueryClient();
  const toast = useToast();
  const [cancelling, setCancelling] = useState<HousekeepingRequest | null>(null);
  const [rateFor, setRateFor] = useState<string | null>(null);
  const [stars, setStars] = useState(0);
  const [review, setReview] = useState('');
  const [showErrors, setShowErrors] = useState(false);

  const query = useQuery({
    queryKey: HOUSEKEEPING_KEY,
    queryFn: () => api.get<HousekeepingRequest[]>('/housekeeping'),
  });

  const cancel = useMutation<unknown, Error, HousekeepingRequest>({
    mutationFn: (r) => api.patch(`/housekeeping/${r.id}/cancel`, {}),
    onSuccess: (_res, r) => {
      void qc.invalidateQueries({ queryKey: HOUSEKEEPING_KEY });
      toast.show({
        tone: 'success',
        message: `${cleaningLabel(r.type)} on ${whenLabel(r)} cancelled.`,
      });
    },
    onError: (err) =>
      toast.show({
        tone: 'danger',
        message: `Not cancelled. ${err.message || 'Please try again.'}`,
      }),
  });

  const rate = useMutation<unknown, Error, { id: string; rating: number; review?: string }>({
    mutationFn: ({ id, ...body }) => api.patch(`/housekeeping/${id}/rate`, body),
    onSuccess: () => {
      setRateFor(null);
      setStars(0);
      setReview('');
      setShowErrors(false);
      void qc.invalidateQueries({ queryKey: HOUSEKEEPING_KEY });
      toast.show({ tone: 'success', message: 'Thank you for rating it.' });
    },
    onError: (err) =>
      toast.show({ tone: 'danger', message: `Not sent. ${err.message || 'Please try again.'}` }),
  });

  const openRating = (id: string) => {
    setRateFor(id);
    setStars(0);
    setReview('');
    setShowErrors(false);
  };

  const sendRating = (id: string) => {
    if (stars === 0) {
      setShowErrors(true);
      return;
    }
    const words = review.trim();
    rate.mutate({ id, rating: stars, ...(words ? { review: words } : {}) });
  };

  const rating = (r: HousekeepingRequest, label: string, when: string) => {
    const rated = ratingOf(r);
    if (rated > 0) {
      return (
        <View
          style={styles.rated}
          accessible
          accessibilityLabel={`You rated it ${ratingWords(rated)}`}
        >
          <Text variant="body">You rated it</Text>
          <Stars rating={rated} />
        </View>
      );
    }
    if (rateFor !== r.id) {
      return (
        <Button
          tone="outline"
          icon="star-outline"
          fullWidth
          accessibilityLabel={`Rate the ${label.toLowerCase()} on ${when}`}
          onPress={() => openRating(r.id)}
        >
          Rate this cleaning
        </Button>
      );
    }
    return (
      <Stack gap="sm" align="center">
        <StarPicker
          value={stars}
          onChange={(n) => {
            setStars(n);
            setShowErrors(false);
          }}
        />
        <RatingHint rating={stars} showErrors={showErrors} />
        <View style={styles.full}>
          <TextField
            label="Anything to add? (optional)"
            value={review}
            onChangeText={setReview}
            multiline
            lines={3}
            maxLength={500}
          />
        </View>
        <Button
          tone="secondary"
          fullWidth
          loading={rate.isPending}
          disabled={rate.isPending}
          onPress={() => sendRating(r.id)}
        >
          Send rating
        </Button>
      </Stack>
    );
  };

  const card = (r: HousekeepingRequest) => {
    const status = cleaningStatus(r.status);
    const label = cleaningLabel(r.type);
    const when = whenLabel(r);
    return (
      <Card key={r.id} padding="lg">
        <Stack gap="sm">
          <View style={styles.head}>
            <Text variant="bodyStrong" style={styles.flex1}>
              {label}
            </Text>
            <StatusChip tone={status.tone}>{status.label}</StatusChip>
          </View>
          <Text variant="body" tone="muted">
            {when}
          </Text>
          {r.notes ? <Text variant="body">{r.notes}</Text> : null}
          {canCancel(r) ? (
            <Button
              tone="outline"
              icon="close-circle-outline"
              fullWidth
              accessibilityLabel={`Cancel ${label.toLowerCase()} on ${when}`}
              loading={cancel.isPending && cancel.variables?.id === r.id}
              disabled={cancel.isPending}
              onPress={() => setCancelling(r)}
            >
              Cancel cleaning
            </Button>
          ) : null}
          {r.status === 'COMPLETED' ? rating(r, label, when) : null}
        </Stack>
      </Card>
    );
  };

  let body;
  if (query.isPending) {
    body = [1, 2].map((i) => <Skeleton key={i} height={112} radius={radiusRoles.card} />);
  } else if (query.isError && !query.data) {
    body = (
      <ErrorState
        body="Your cleanings could not be loaded. Please try again."
        onRetry={() => void query.refetch()}
      />
    );
  } else if (query.data.length === 0) {
    body = (
      <EmptyState
        icon="sparkles-outline"
        title="No cleaning booked"
        body="Book a regular or deep clean, and housekeeping will come to your flat."
        action={{ label: 'Book a cleaning', onPress: book }}
      />
    );
  } else {
    const coming = query.data.filter(isUpcoming).sort(byTime);
    const past = query.data
      .filter((r) => !isUpcoming(r))
      .sort((a, b) => byTime(b, a))
      .slice(0, PAST_SHOWN);
    body = (
      <>
        {coming.length > 0 ? (
          <Stack gap="sm" testID="housekeeping-coming">
            <Text variant="headline" accessibilityRole="header">
              Coming up
            </Text>
            {coming.map(card)}
          </Stack>
        ) : null}
        {past.length > 0 ? (
          <Stack gap="sm" testID="housekeeping-past">
            <Text variant="headline" accessibilityRole="header">
              Past
            </Text>
            {past.map(card)}
          </Stack>
        ) : null}
      </>
    );
  }

  return (
    <Screen
      header={
        <ScreenHeader
          variant="large"
          title="Housekeeping"
          subtitle="Cleaning for your flat, at a time that suits you."
          onBack={back}
        />
      }
      footer={
        query.data && query.data.length > 0 ? (
          <Button icon="add" fullWidth onPress={book}>
            Book a cleaning
          </Button>
        ) : undefined
      }
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      {body}
      <ConfirmDialog
        testID="cancel-cleaning-dialog"
        visible={cancelling !== null}
        title="Cancel this cleaning?"
        body={cancelling ? `${cleaningLabel(cancelling.type)}, ${whenLabel(cancelling)}.` : ''}
        confirmLabel="Cancel cleaning"
        cancelLabel="Keep it"
        destructive
        onConfirm={() => {
          if (cancelling) cancel.mutate(cancelling);
          setCancelling(null);
        }}
        onCancel={() => setCancelling(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex1: { flex: 1 },
  full: { alignSelf: 'stretch' },
  rated: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
