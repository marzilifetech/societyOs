import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  SegmentedControl,
  Skeleton,
  Text,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { flatLabel, type ResidentBrief } from '@societyos/api-client';

import { ErrorCard } from '../../src/components/ErrorCard';
import { AppHeader } from '../../src/components/ui/AppHeader';
import { api } from '../../src/lib/api';
import { getUnwrappedArray } from '../../src/lib/unwrapped-get';

/**
 * Gate log (BRD §3.1.1): who is inside now, who came today, who is expected.
 * Only "Inside now" offers Check out — the one action a guard takes here.
 */

type View3 = 'inside' | 'today' | 'expected';

type VisitorResident = ResidentBrief & {
  name?: string | null;
  unit?: { tower?: string | null; flatNumber?: string | null } | null;
};

type GateRow = {
  id: string;
  name: string;
  type?: string | null;
  status?: string | null;
  purpose?: string | null;
  checkedInAt?: string | null;
  checkedOutAt?: string | null;
  validFrom?: string | null;
  resident?: VisitorResident | null;
};

const VIEWS: { value: View3; label: string }[] = [
  { value: 'inside', label: 'Inside now' },
  { value: 'today', label: 'Today' },
  { value: 'expected', label: 'Expected' },
];

const EMPTY: Record<View3, { title: string; body: string }> = {
  inside: { title: 'Nobody inside right now', body: 'Visitors you let in appear here.' },
  today: { title: 'No visitors yet today', body: 'Everyone who comes through the gate today.' },
  expected: { title: 'Nobody expected today', body: 'Passes residents create appear here.' },
};

const KIND: Record<string, string> = {
  GUEST: 'Guest',
  DELIVERY: 'Delivery',
  CAB: 'Cab',
  SERVICE: 'Service',
  DAILY_HELP: 'Daily help',
  DOMESTIC_HELP: 'Daily help',
};

/** Kinds the server stores as a GUEST with the kind leading the purpose ("Cab · Uber"). */
const PURPOSE_KINDS = ['Cab', 'Service', 'Daily help'];

function kindLabel(type: string | null | undefined, purpose?: string | null): string {
  const byPurpose = PURPOSE_KINDS.find((k) => purpose === k || purpose?.startsWith(`${k} · `));
  if (byPurpose) return byPurpose;
  if (!type) return 'Visitor';
  const key = type.toUpperCase();
  return KIND[key] ?? key.charAt(0) + key.slice(1).toLowerCase().replace(/_/g, ' ');
}

function flatAndResident(r: VisitorResident | null | undefined): string | null {
  const flat =
    flatLabel(r?.flat) ??
    flatLabel(r?.unit ? { block: r.unit.tower ?? '', number: r.unit.flatNumber ?? '' } : null);
  const who = r?.user?.name || r?.name || null;
  if (flat && who) return `Flat ${flat} · ${who}`;
  if (flat) return `Flat ${flat}`;
  return who;
}

/** "Inside 1 h 35 min" — the guard's question is how long, not since when. */
function insideFor(since: string | null | undefined, now: Date = new Date()): string | null {
  const start = since ? Date.parse(since) : Number.NaN;
  if (Number.isNaN(start)) return null;
  const mins = Math.max(0, Math.floor((now.getTime() - start) / 60_000));
  if (mins < 1) return 'Just arrived';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `Inside ${m} min`;
  return m === 0 ? `Inside ${h} h` : `Inside ${h} h ${m} min`;
}

const clock = (iso: string | null | undefined) => {
  const t = iso ? Date.parse(iso) : Number.NaN;
  return Number.isNaN(t)
    ? null
    : new Date(t).toLocaleTimeString('en-IN', {
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Asia/Kolkata',
      });
};

function timeLine(view: View3, v: GateRow): string | null {
  if (view === 'inside') return insideFor(v.checkedInAt);
  if (view === 'expected') return v.purpose || null;
  const inAt = clock(v.checkedInAt);
  const outAt = clock(v.checkedOutAt);
  if (inAt && outAt) return `In ${inAt} · Out ${outAt}`;
  if (inAt) return `In ${inAt}`;
  return v.purpose || null;
}

const reason = (err: unknown) =>
  err instanceof Error && err.message ? err.message : 'Please try again.';

export default function GateLogScreen() {
  const ds = useDesignSystem();
  const toast = useToast();
  const qc = useQueryClient();
  const [view, setView] = useState<View3>('inside');
  const [leaving, setLeaving] = useState<GateRow | null>(null);

  const queryKey = ['staff-gate-log', view] as const;
  const {
    data: rows = [],
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey,
    queryFn: () => getUnwrappedArray<GateRow>(`/staff/visitors?view=${view}`),
    refetchInterval: 30_000,
  });

  const checkOut = useMutation({
    mutationFn: (v: GateRow) => api.patch(`/visitors/${v.id}/check-out`, {}),
    onSuccess: (_res, v) => {
      qc.setQueryData<GateRow[]>(['staff-gate-log', 'inside'], (old) =>
        old?.filter((r) => r.id !== v.id),
      );
      void qc.invalidateQueries({ queryKey: ['staff-gate-log'] });
      toast.show({ message: `${v.name} checked out`, tone: 'success' });
    },
    onError: (err: unknown, v) =>
      toast.show({ message: `Could not check out ${v.name}. ${reason(err)}`, tone: 'danger' }),
  });

  let body;
  if (isLoading) {
    body = (
      <View testID="gate-log-loading" style={styles.gap}>
        <Skeleton height={112} radius={radiusRoles.card} />
        <Skeleton height={112} radius={radiusRoles.card} />
        <Skeleton height={112} radius={radiusRoles.card} />
      </View>
    );
  } else if (isError) {
    body = <ErrorCard message="Could not load the gate log." onRetry={() => void refetch()} />;
  } else if (rows.length === 0) {
    body = (
      <Card padding="none">
        <EmptyState icon="shield-checkmark-outline" {...EMPTY[view]} />
      </Card>
    );
  } else {
    body = rows.map((v) => {
      const where = flatAndResident(v.resident);
      const when = timeLine(view, v);
      return (
        <Card key={v.id}>
          <View style={styles.row}>
            <View style={[styles.flex1, styles.gapTight]}>
              <Text variant="title3">{v.name}</Text>
              {where ? (
                <Text variant="body" tone="muted">
                  {where}
                </Text>
              ) : null}
              {when ? (
                <Text variant="caption" tone="muted">
                  {when}
                </Text>
              ) : null}
            </View>
            <Badge tone="neutral">{kindLabel(v.type, v.purpose)}</Badge>
          </View>
          {view === 'inside' ? (
            <View style={{ marginTop: ds.sizes.sectionGap }}>
              <Button
                tone="outline"
                fullWidth
                icon="log-out-outline"
                disabled={checkOut.isPending}
                loading={checkOut.isPending && checkOut.variables?.id === v.id}
                onPress={() => setLeaving(v)}
                accessibilityLabel={`Check out ${v.name}`}
              >
                Check out
              </Button>
            </View>
          ) : null}
        </Card>
      );
    });
  }

  return (
    <SafeAreaView
      testID="staff-gate-log"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader title="Gate log" subtitle="Who is in, who came, who is due" />
      <ScrollView
        contentContainerStyle={[styles.gap, { padding: ds.sizes.screenPadding }]}
        refreshControl={
          <RefreshControl
            refreshing={isFetching && !isLoading}
            onRefresh={() => void refetch()}
            tintColor={ds.colors['primary-ink']}
            colors={[ds.colors['primary-ink']]}
          />
        }
      >
        <SegmentedControl
          options={VIEWS}
          value={view}
          onChange={setView}
          accessibilityLabel="Gate log view"
        />
        {body}
      </ScrollView>
      <ConfirmDialog
        visible={!!leaving}
        title="Check out this visitor?"
        body={leaving ? `${leaving.name} has left the society.` : undefined}
        confirmLabel="Check out"
        testID="checkout-dialog"
        onConfirm={() => {
          if (leaving) checkOut.mutate(leaving);
          setLeaving(null);
        }}
        onCancel={() => setLeaving(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex1: { flex: 1 },
  gap: { gap: 12 },
  gapTight: { gap: 4 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
});
