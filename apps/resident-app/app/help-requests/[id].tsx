import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Banner,
  BottomSheet,
  Button,
  Card,
  ChipGroup,
  Divider,
  ErrorState,
  Screen,
  ScreenHeader,
  Skeleton,
  StatusChip,
  Tappable,
  Text,
  TextField,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { api } from '../../src/lib/api';
import {
  conciergeStatus,
  conciergeStatusTone,
  conciergeStepIndex,
  conciergeTypeLabel,
  findHelpCategory,
  isConciergeCancelled,
  isConciergeCompleted,
} from '../../src/utils/concierge';

type HelpRequest = {
  id: string;
  category?: string;
  type?: string;
  description: string;
  urgency?: string;
  status: string;
  createdAt: string;
  preferredTime?: string;
  staffName?: string;
  /** Prisma Decimal — a string when set. */
  rating?: number | string | null;
};

const STEPS = ['Requested', 'Assigned', 'On the way', 'Completed'];

const CANCEL_REASONS = [
  'No longer needed',
  'Issue resolved itself',
  'Incorrect category',
  'Duplicate request',
  'Other reason',
].map((r) => ({ value: r, label: r }));

function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (!iso || isNaN(d.getTime())) return '—';
  return `${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, ${d.toLocaleTimeString(
    'en-IN',
    { hour: '2-digit', minute: '2-digit', hour12: true },
  )}`;
}

const back = () => (router.canGoBack() ? router.back() : router.replace('/help-requests'));

/**
 * Concierge → a request's tracker: where it is, its details, and the two
 * things a resident can do with it. Cancel is offered only before anyone
 * takes the request (the desk refuses it after); rating only once it is
 * done, and only once.
 */
export default function TrackRequestScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [sheet, setSheet] = useState<'cancel' | 'rate' | null>(null);

  const query = useQuery<HelpRequest>({
    queryKey: ['help-request', id],
    queryFn: () => api.get<HelpRequest>(`/concierge-requests/${id}`),
    enabled: !!id,
  });

  const header = <ScreenHeader variant="compact" title="Your request" onBack={back} />;

  if (query.isPending) {
    return (
      <Screen header={header}>
        <Skeleton height={88} radius={radiusRoles.card} />
        <Skeleton height={240} radius={radiusRoles.card} />
      </Screen>
    );
  }
  const request = query.data;
  if (!request) {
    return (
      <Screen header={header}>
        <ErrorState onRetry={() => void query.refetch()} />
      </Screen>
    );
  }

  const label = request.category ?? conciergeTypeLabel(request.type);
  const status = conciergeStatus(request.status);
  const completed = isConciergeCompleted(request.status);
  const cancelled = isConciergeCancelled(request.status);
  const rating = Number(request.rating) || 0;
  // The desk only lets a request be cancelled before someone takes it.
  const canCancel = String(request.status ?? '').toUpperCase() === 'PENDING';

  let footer;
  if (completed && !rating) {
    footer = (
      <Button size="lg" fullWidth icon="star-outline" onPress={() => setSheet('rate')}>
        Rate the service
      </Button>
    );
  } else if (canCancel) {
    footer = (
      <Button size="lg" tone="outline" fullWidth onPress={() => setSheet('cancel')}>
        Cancel request
      </Button>
    );
  }

  return (
    <Screen
      header={header}
      footer={footer}
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      <SummaryCard request={request} label={label} />

      {cancelled ? (
        <Banner tone="neutral" title="This request was cancelled." />
      ) : (
        <Card>
          <Text variant="headline">Progress</Text>
          <Steps current={conciergeStepIndex(request.status)} completed={completed} />
        </Card>
      )}

      {rating ? <Banner tone="success" title={`You rated this ${rating} out of 5.`} /> : null}

      <Card>
        <View style={styles.gap}>
          <Text variant="headline">Details</Text>
          <Detail label="Status" value={status.label} />
          <Detail label="Requested on" value={fmtDate(request.createdAt)} />
          <Detail label="Preferred time" value={request.preferredTime ?? 'Not specified'} />
          <Detail label="Staff" value={request.staffName ?? 'Not assigned yet'} />
          {request.description ? <Detail label="Details" value={request.description} /> : null}
        </View>
      </Card>

      <CancelSheet id={id} visible={sheet === 'cancel'} onClose={() => setSheet(null)} />
      <RatingSheet id={id} visible={sheet === 'rate'} onClose={() => setSheet(null)} />
    </Screen>
  );
}

function SummaryCard({ request, label }: { request: HelpRequest; label: string }) {
  const ds = useDesignSystem();
  const icon = findHelpCategory(request.category ?? request.type)?.icon ?? 'help-circle-outline';
  return (
    <Card>
      <View style={styles.row}>
        <View style={[styles.icon, { backgroundColor: ds.colors['band-subtle'] }]}>
          <Ionicons name={icon} size={24} color={ds.colors['primary-ink']} />
        </View>
        <View style={styles.flex1}>
          <Text variant="headline">{label}</Text>
          <Text variant="caption" tone="muted">
            {fmtDate(request.createdAt)}
          </Text>
        </View>
        <StatusChip tone={conciergeStatusTone(request.status)}>
          {conciergeStatus(request.status).label}
        </StatusChip>
      </View>
    </Card>
  );
}

/** The four steps, each said in words: done, now, or not yet. */
function Steps({ current, completed }: { current: number; completed: boolean }) {
  const ds = useDesignSystem();
  return (
    <View style={styles.steps}>
      {STEPS.map((step, i) => {
        const done = i < current || (completed && i === current);
        const now = i === current && !completed;
        let state = 'not yet';
        if (done) state = 'done';
        else if (now) state = 'now';
        return (
          <View key={step} accessible accessibilityLabel={`${step}: ${state}`} style={styles.step}>
            <View
              style={[
                styles.dot,
                done && {
                  backgroundColor: ds.tones.success.ink,
                  borderColor: ds.tones.success.ink,
                },
                now && { borderColor: ds.colors.ring, backgroundColor: ds.colors.card },
                !done &&
                  !now && { borderColor: ds.colors.border, backgroundColor: ds.colors.muted },
              ]}
            >
              {done ? <Ionicons name="checkmark" size={18} color={ds.colors.card} /> : null}
            </View>
            <Text variant={now ? 'bodyStrong' : 'body'} tone={done || now ? 'default' : 'muted'}>
              {step}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <>
      <Divider />
      <View style={styles.detail}>
        <Text variant="body" tone="muted">
          {label}
        </Text>
        <Text variant="bodyStrong" style={styles.value}>
          {value}
        </Text>
      </View>
    </>
  );
}

function useRefreshRequest(id: string) {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ['concierge-requests'] });
    void qc.invalidateQueries({ queryKey: ['help-request', id] });
  };
}

function CancelSheet({
  id,
  visible,
  onClose,
}: {
  id: string;
  visible: boolean;
  onClose: () => void;
}) {
  const toast = useToast();
  const refresh = useRefreshRequest(id);
  const [reason, setReason] = useState<string | null>(null);
  const [comments, setComments] = useState('');

  const cancel = useMutation<unknown, Error, { reason?: string }>({
    mutationFn: (body) => api.patch(`/concierge/${id}/cancel`, body),
    onSuccess: () => {
      refresh();
      onClose();
      toast.show({ tone: 'success', message: 'Request cancelled. The desk has been told.' });
    },
  });

  const submit = () => {
    const text = [reason, comments.trim()].filter(Boolean).join(' — ');
    cancel.mutate(text ? { reason: text } : {});
  };

  return (
    <BottomSheet
      testID="cancel-sheet"
      visible={visible}
      title="Cancel this request?"
      onClose={onClose}
      closeLabel="Keep request"
    >
      <View style={styles.sheet}>
        <Text variant="label">Why are you cancelling? (optional)</Text>
        <ChipGroup<string>
          accessibilityLabel="Reason"
          options={CANCEL_REASONS}
          value={reason ? [reason] : []}
          onChange={(next) => setReason(next[0] ?? null)}
        />
        <TextField
          label="Anything else? (optional)"
          value={comments}
          onChangeText={setComments}
          multiline
          maxLength={500}
        />
        {cancel.isError ? (
          <Banner tone="danger" title="Not cancelled" body={cancel.error.message} />
        ) : null}
        <Button
          tone="destructive"
          fullWidth
          loading={cancel.isPending}
          disabled={cancel.isPending}
          onPress={submit}
        >
          Cancel this request
        </Button>
      </View>
    </BottomSheet>
  );
}

function RatingSheet({
  id,
  visible,
  onClose,
}: {
  id: string;
  visible: boolean;
  onClose: () => void;
}) {
  const ds = useDesignSystem();
  const toast = useToast();
  const refresh = useRefreshRequest(id);
  const [stars, setStars] = useState(0);
  const [review, setReview] = useState('');

  const rate = useMutation<unknown, Error, { rating: number; review?: string }>({
    mutationFn: (body) => api.post(`/concierge-requests/${id}/rate`, body),
    onSuccess: () => {
      refresh();
      onClose();
      toast.show({ tone: 'success', message: 'Thank you for rating. It helps the desk improve.' });
    },
  });

  const submit = () => {
    if (!stars) return;
    rate.mutate({ rating: stars, ...(review.trim() ? { review: review.trim() } : {}) });
  };

  return (
    <BottomSheet
      testID="rating-sheet"
      visible={visible}
      title="How was the help?"
      onClose={onClose}
      closeLabel="Not now"
    >
      <View style={styles.sheet}>
        <View accessibilityRole="radiogroup" style={styles.stars}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Tappable
              key={n}
              accessibilityRole="radio"
              accessibilityLabel={n === 1 ? '1 star' : `${n} stars`}
              accessibilityState={{ checked: stars === n }}
              onPress={() => setStars(n)}
              style={styles.star}
            >
              <Ionicons
                name={n <= stars ? 'star' : 'star-outline'}
                size={36}
                color={n <= stars ? ds.tones.warning.ink : ds.colors['muted-foreground']}
              />
            </Tappable>
          ))}
        </View>
        <TextField
          label="Comments (optional)"
          value={review}
          onChangeText={setReview}
          multiline
          maxLength={500}
        />
        {rate.isError ? <Banner tone="danger" title="Not sent" body={rate.error.message} /> : null}
        <Button
          fullWidth
          loading={rate.isPending}
          disabled={!stars || rate.isPending}
          onPress={submit}
        >
          Send rating
        </Button>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  gap: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: {
    width: 48,
    height: 48,
    borderRadius: radiusRoles.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  steps: { gap: 16, marginTop: 12 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dot: {
    width: 32,
    height: 32,
    borderRadius: radiusRoles.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detail: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  value: { flexShrink: 1, textAlign: 'right' },
  sheet: { gap: 16 },
  stars: { flexDirection: 'row', justifyContent: 'center', gap: 4 },
  star: { padding: 6 },
});
