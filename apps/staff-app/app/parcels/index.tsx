import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Image, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import {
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
import { elapsedWords } from '../../src/lib/elapsed';
import { unwrapList } from '../../src/lib/unwrapped-get';

/**
 * Parcels at the gate (BRD §3.1.1): what is waiting, and handing one over.
 * The server filters by status, so an old uncollected parcel is never lost
 * behind a page of newer ones.
 */

type Tab = 'PENDING' | 'COLLECTED';

type Parcel = {
  id: string;
  courierName: string;
  trackingNumber?: string | null;
  photoUrl?: string | null;
  status?: string | null;
  arrivedAt?: string | null;
  collectedAt?: string | null;
  resident?: ResidentBrief | null;
};

const TABS: { value: Tab; label: string }[] = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'COLLECTED', label: 'Handed over' },
];

const THUMB = 64;

const reason = (err: unknown) =>
  err instanceof Error && err.message ? err.message : 'Please try again.';

function flatOf(p: Parcel): string | null {
  const flat = flatLabel(p.resident?.flat);
  return flat ? `Flat ${flat}` : null;
}

function forWhom(p: Parcel): string | null {
  const flat = flatOf(p);
  const who = p.resident?.user?.name;
  if (flat && who) return `${flat} · ${who}`;
  return flat ?? who ?? null;
}

function whenLine(tab: Tab, p: Parcel): string | null {
  if (tab === 'PENDING') {
    if (!p.arrivedAt) return null;
    const words = elapsedWords(p.arrivedAt);
    return words ? `Arrived ${words} ago` : 'Arrived just now';
  }
  const at = p.collectedAt ? Date.parse(p.collectedAt) : Number.NaN;
  if (Number.isNaN(at)) return null;
  return `Handed over ${new Date(at).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  })}`;
}

export default function ParcelsScreen() {
  const ds = useDesignSystem();
  const toast = useToast();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('PENDING');
  const [handing, setHanding] = useState<Parcel | null>(null);

  const {
    data: parcels = [],
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ['staff-parcels', tab],
    queryFn: () => unwrapList<Parcel>(`/packages?status=${tab}&limit=100`),
    refetchInterval: 60_000,
  });

  const handOver = useMutation({
    mutationFn: (p: Parcel) => api.patch(`/packages/${p.id}/collect`, {}),
    onSuccess: (_res, p) => {
      qc.setQueryData<Parcel[]>(['staff-parcels', 'PENDING'], (old) =>
        old?.filter((x) => x.id !== p.id),
      );
      void qc.invalidateQueries({ queryKey: ['staff-parcels'] });
      const flat = flatOf(p);
      toast.show({
        message: `${p.courierName} parcel handed over${flat ? ` to ${flat}` : ''}`,
        tone: 'success',
      });
    },
    onError: (err: unknown) =>
      toast.show({ message: `Could not mark it handed over. ${reason(err)}`, tone: 'danger' }),
  });

  let body;
  if (isLoading) {
    body = (
      <View testID="parcels-loading" style={styles.gap}>
        <Skeleton height={104} radius={radiusRoles.card} />
        <Skeleton height={104} radius={radiusRoles.card} />
        <Skeleton height={104} radius={radiusRoles.card} />
      </View>
    );
  } else if (isError) {
    body = <ErrorCard message="Could not load parcels." onRetry={() => void refetch()} />;
  } else if (parcels.length === 0) {
    body = (
      <Card padding="none">
        <EmptyState
          icon="cube-outline"
          title={tab === 'PENDING' ? 'No parcels waiting' : 'Nothing handed over yet'}
          body={
            tab === 'PENDING'
              ? 'Parcels you log at the gate wait here until the resident collects them.'
              : 'Parcels residents have collected appear here.'
          }
        />
      </Card>
    );
  } else {
    body = parcels.map((p) => {
      const whom = forWhom(p);
      const when = whenLine(tab, p);
      return (
        <Card key={p.id}>
          <View style={styles.row}>
            {p.photoUrl ? (
              <Image
                source={{ uri: p.photoUrl }}
                style={[styles.thumb, { backgroundColor: ds.colors.muted }]}
                accessibilityIgnoresInvertColors
                accessible
                accessibilityLabel={`Photo of the ${p.courierName} parcel`}
              />
            ) : null}
            <View style={[styles.flex1, styles.gapTight]}>
              <Text variant="title3">{p.courierName}</Text>
              {whom ? (
                <Text variant="body" tone="muted">
                  {whom}
                </Text>
              ) : null}
              {when ? (
                <Text variant="caption" tone="muted">
                  {when}
                </Text>
              ) : null}
              {p.trackingNumber ? (
                <Text variant="caption" tone="muted">
                  Tracking {p.trackingNumber}
                </Text>
              ) : null}
            </View>
          </View>
          {tab === 'PENDING' ? (
            <View style={{ marginTop: ds.sizes.sectionGap }}>
              <Button
                tone="outline"
                fullWidth
                icon="checkmark-done-outline"
                disabled={handOver.isPending}
                loading={handOver.isPending && handOver.variables?.id === p.id}
                onPress={() => setHanding(p)}
                accessibilityLabel={`Hand over the ${p.courierName} parcel${
                  flatOf(p) ? ` for ${flatOf(p)}` : ''
                }`}
              >
                Handed over
              </Button>
            </View>
          ) : null}
        </Card>
      );
    });
  }

  return (
    <SafeAreaView
      testID="staff-parcels"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader
        title="Parcels"
        subtitle="Waiting at the gate"
        right={
          <Button
            size="sm"
            tone="inverse"
            icon="add"
            onPress={() => router.push('/parcels/new' as never)}
          >
            Log parcel
          </Button>
        }
      />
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
          options={TABS}
          value={tab}
          onChange={setTab}
          accessibilityLabel="Which parcels"
        />
        {body}
      </ScrollView>
      <ConfirmDialog
        visible={!!handing}
        title="Hand over this parcel?"
        body={
          handing
            ? `The ${handing.courierName} parcel${
                flatOf(handing) ? ` for ${flatOf(handing)}` : ''
              } is marked collected, and the resident is told.`
            : undefined
        }
        confirmLabel="Handed over"
        testID="handover-dialog"
        onConfirm={() => {
          if (handing) handOver.mutate(handing);
          setHanding(null);
        }}
        onCancel={() => setHanding(null)}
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
  thumb: { width: THUMB, height: THUMB, borderRadius: radiusRoles.control },
});
