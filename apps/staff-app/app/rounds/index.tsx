import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Banner,
  Button,
  Card,
  EmptyState,
  Skeleton,
  Text,
  TextField,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { unwrapApiEnvelope } from '@societyos/api-client';

import { ErrorCard } from '../../src/components/ErrorCard';
import { AppHeader } from '../../src/components/ui/AppHeader';
import { api } from '../../src/lib/api';
import { istDateTimeLabel } from '../../src/lib/ist-time';
import { roundClock, tookWords } from '../../src/lib/round-clock';
import { getUnwrapped } from '../../src/lib/unwrapped-get';

/** A patrol round as GET /staff/rounds returns it. */
interface Round {
  id: string;
  status: 'IN_PROGRESS' | 'COMPLETED' | 'ABANDONED';
  startedAt: string;
  completedAt: string | null;
  durationMin: number | null;
  notes: string | null;
}

const ROUNDS_KEY = ['staff-rounds'] as const;
const MAX_NOTES = 1000;

const errorText = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

const statusOf = (err: unknown) => (err as { status?: number } | null)?.status;

/**
 * Patrol rounds (BRD §3.1.2): start one when you begin walking, close it
 * with what you found. Saved on the server as it happens, so the clock
 * survives the app closing and the office sees every round.
 */
export default function RoundsScreen() {
  const ds = useDesignSystem();
  const toast = useToast();
  const qc = useQueryClient();
  const [notes, setNotes] = useState('');

  const {
    data: rounds = [],
    isLoading,
    isError,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ROUNDS_KEY,
    queryFn: async () => (await getUnwrapped<{ items?: Round[] }>('/staff/rounds'))?.items ?? [],
  });

  const open = rounds.find((r) => r.status === 'IN_PROGRESS') ?? null;
  const history = rounds.filter((r) => r.status === 'COMPLETED');

  // The running clock: ticks once a second while a round is open.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!open) return undefined;
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, [open]);

  const start = useMutation({
    mutationFn: async () =>
      unwrapApiEnvelope<Round>(await api.post<object>('/security/rounds/start', {})),
    onSuccess: (round) => {
      qc.setQueryData<Round[]>(ROUNDS_KEY, (prev = []) => [round, ...prev]);
    },
    onError: (err) => {
      if (statusOf(err) === 409) {
        // Started on another phone, or a tap the server already took.
        toast.show({ message: 'You already have a round in progress', tone: 'warning' });
        void refetch();
        return;
      }
      toast.show({
        message: `Could not start the round. ${errorText(err, 'Please try again.')}`,
        tone: 'danger',
      });
    },
  });

  const complete = useMutation({
    mutationFn: async (round: Round) => {
      const text = notes.trim();
      const raw = await api.patch<object>(
        `/security/rounds/${encodeURIComponent(round.id)}/complete`,
        text ? { notes: text } : {},
      );
      return { ...round, ...unwrapApiEnvelope<Partial<Round>>(raw) };
    },
    onSuccess: (done) => {
      qc.setQueryData<Round[]>(ROUNDS_KEY, (prev = []) =>
        prev.map((r) => (r.id === done.id ? done : r)),
      );
      setNotes('');
      toast.show({ message: 'Round completed', tone: 'success' });
    },
  });

  let current;
  if (open) {
    current = (
      <Card testID="round-in-progress">
        <View style={styles.gap}>
          <Text variant="label" tone="primary">
            Round in progress
          </Text>
          <Text
            variant="display"
            accessibilityRole="timer"
            style={[styles.clock, { color: ds.colors.foreground }]}
          >
            {roundClock(open.startedAt, now)}
          </Text>
          <Text variant="caption" tone="muted">
            Started {istDateTimeLabel(open.startedAt)}
          </Text>
          <TextField
            label="Notes (optional)"
            value={notes}
            onChangeText={setNotes}
            placeholder="Anything you found: an open gate, a light out"
            multiline
            lines={3}
            maxLength={MAX_NOTES}
          />
          {complete.isError ? (
            <Banner
              tone="danger"
              title="Round not completed"
              body={errorText(complete.error, 'Please try again.')}
            />
          ) : null}
          <Button
            size="lg"
            fullWidth
            icon="checkmark-circle-outline"
            loading={complete.isPending}
            disabled={complete.isPending}
            onPress={() => complete.mutate(open)}
          >
            Complete round
          </Button>
        </View>
      </Card>
    );
  } else {
    current = (
      <Card>
        <View style={styles.gap}>
          <Text variant="headline">Ready for a round?</Text>
          <Text variant="body" tone="muted">
            Start when you begin walking. The clock keeps going if you close the app.
          </Text>
          <Button
            size="lg"
            fullWidth
            icon="walk-outline"
            loading={start.isPending}
            disabled={start.isPending}
            onPress={() => start.mutate()}
          >
            Start round
          </Button>
        </View>
      </Card>
    );
  }

  let body;
  if (isLoading) {
    body = (
      <View testID="rounds-loading" style={styles.gap}>
        <Skeleton height={160} radius={radiusRoles.card} />
        <Skeleton height={80} radius={radiusRoles.card} />
        <Skeleton height={80} radius={radiusRoles.card} />
      </View>
    );
  } else if (isError) {
    body = <ErrorCard message="Could not load your rounds." onRetry={() => void refetch()} />;
  } else {
    body = (
      <>
        {current}
        <Text variant="headline" accessibilityRole="header">
          Last 30 days
        </Text>
        {history.length === 0 ? (
          <Card padding="none">
            <EmptyState
              icon="walk-outline"
              title="No rounds yet"
              body="Rounds you complete appear here."
            />
          </Card>
        ) : (
          history.map((r) => {
            const took = tookWords(r.durationMin);
            return (
              <Card key={r.id}>
                <View style={styles.gapTight}>
                  <Text variant="bodyStrong">{istDateTimeLabel(r.startedAt)}</Text>
                  {took ? (
                    <Text variant="body" tone="muted">
                      {took}
                    </Text>
                  ) : null}
                  {r.notes ? <Text variant="body">{r.notes}</Text> : null}
                </View>
              </Card>
            );
          })
        )}
      </>
    );
  }

  return (
    <SafeAreaView
      testID="staff-rounds"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader title="Patrol rounds" subtitle="Walk the premises, log each round" />
      <ScrollView
        contentContainerStyle={[styles.gap, { padding: ds.sizes.screenPadding }]}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />
        }
      >
        {body}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  gap: { gap: 12 },
  gapTight: { gap: 4 },
  clock: { fontVariant: ['tabular-nums'] },
});
