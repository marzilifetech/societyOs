import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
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
 * GET /staff/visitors has sent the resident in two shapes: `user.name` +
 * `flat.{block,number}` (ResidentBrief), and `name` + `unit.{tower,flatNumber}`.
 * Reading only the first rendered "Visiting resident · Flat —" for the other.
 */
type VisitorResident = ResidentBrief & {
  name?: string | null;
  unit?: { tower?: string | null; flatNumber?: string | null } | null;
};

type VisitorRow = {
  id: string;
  name: string;
  phone?: string;
  purpose?: string;
  approvalStatus?: string;
  status?: string;
  resident?: VisitorResident | null;
  createdAt?: string;
};

function residentName(r: VisitorResident | null | undefined): string | null {
  return r?.user?.name || r?.name || null;
}

function residentFlat(r: VisitorResident | null | undefined): string | null {
  return (
    flatLabel(r?.flat) ??
    flatLabel(r?.unit ? { block: r.unit.tower ?? '', number: r.unit.flatNumber ?? '' } : null)
  );
}

const reason = (err: unknown) =>
  err instanceof Error && err.message ? err.message : 'Please try again.';

export default function VisitorApprovalsScreen() {
  const ds = useDesignSystem();
  const toast = useToast();
  const qc = useQueryClient();
  const [rejecting, setRejecting] = useState<VisitorRow | null>(null);

  const {
    data: visitors = [],
    isLoading,
    isError,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ['staff-visitors-pending'],
    queryFn: () => getUnwrappedArray<VisitorRow>('/staff/visitors?approvalStatus=PENDING'),
    refetchInterval: 30_000,
  });

  const approve = useMutation({
    mutationFn: (v: VisitorRow) => api.patch(`/staff/visitors/${v.id}/approve`, {}),
    onSuccess: (_res, v) => {
      void qc.invalidateQueries({ queryKey: ['staff-visitors-pending'] });
      toast.show({ message: `${v.name} is allowed in`, tone: 'success' });
    },
    onError: (err: unknown, v) =>
      toast.show({ message: `Could not approve ${v.name}. ${reason(err)}`, tone: 'danger' }),
  });

  const reject = useMutation({
    mutationFn: (v: VisitorRow) => api.patch(`/staff/visitors/${v.id}/reject`, {}),
    onSuccess: (_res, v) => {
      void qc.invalidateQueries({ queryKey: ['staff-visitors-pending'] });
      toast.show({ message: `${v.name} was turned away`, tone: 'neutral' });
    },
    onError: (err: unknown, v) =>
      toast.show({ message: `Could not reject ${v.name}. ${reason(err)}`, tone: 'danger' }),
  });

  let body;
  if (isLoading) {
    body = (
      <View style={[styles.gap, { padding: ds.sizes.screenPadding }]}>
        <Skeleton height={160} radius={radiusRoles.card} />
        <Skeleton height={160} radius={radiusRoles.card} />
      </View>
    );
  } else if (isError) {
    body = <ErrorCard message="Could not load pending visitors." onRetry={() => void refetch()} />;
  } else {
    const busy = approve.isPending || reject.isPending;
    body = (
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
        {visitors.length === 0 ? (
          <Card padding="none">
            <EmptyState
              icon="checkmark-circle-outline"
              title="No pending approvals"
              body="New visitor requests from residents will appear here."
            />
          </Card>
        ) : (
          visitors.map((v) => (
            <Card key={v.id}>
              <View style={styles.gapTight}>
                <Text variant="title3">{v.name}</Text>
                <Text variant="body" tone="muted">
                  Visiting {residentName(v.resident) ?? 'resident'} · Flat{' '}
                  {residentFlat(v.resident) ?? '—'}
                </Text>
                {v.purpose ? <Text variant="body">{v.purpose}</Text> : null}
                {v.phone ? (
                  <Text variant="caption" tone="muted">
                    {v.phone}
                  </Text>
                ) : null}
              </View>
              {/* Equal targets, the decision named in each. */}
              <View style={[styles.actions, { marginTop: ds.sizes.sectionGap }]}>
                <View style={styles.flex1}>
                  <Button
                    tone="outline"
                    fullWidth
                    icon="close"
                    disabled={busy}
                    loading={reject.isPending && reject.variables?.id === v.id}
                    onPress={() => setRejecting(v)}
                    accessibilityLabel={`Reject ${v.name}`}
                  >
                    Reject
                  </Button>
                </View>
                <View style={styles.flex1}>
                  <Button
                    fullWidth
                    icon="checkmark"
                    disabled={busy}
                    loading={approve.isPending && approve.variables?.id === v.id}
                    onPress={() => approve.mutate(v)}
                    accessibilityLabel={`Approve ${v.name}`}
                  >
                    Approve
                  </Button>
                </View>
              </View>
            </Card>
          ))
        )}
      </ScrollView>
    );
  }

  return (
    <SafeAreaView
      testID="staff-visitors"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader
        title="Visitor approvals"
        subtitle="Waiting today"
        right={
          <Button
            size="sm"
            tone="inverse"
            icon="qr-code-outline"
            onPress={() => router.push('/scan/qr' as never)}
          >
            Scan QR
          </Button>
        }
      />
      {body}
      <ConfirmDialog
        visible={!!rejecting}
        title="Reject this visitor?"
        body={rejecting ? `${rejecting.name} will not be allowed in.` : undefined}
        confirmLabel="Reject"
        destructive
        testID="reject-dialog"
        onConfirm={() => {
          if (rejecting) reject.mutate(rejecting);
          setRejecting(null);
        }}
        onCancel={() => setRejecting(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex1: { flex: 1 },
  gap: { gap: 12 },
  gapTight: { gap: 4 },
  actions: { flexDirection: 'row', gap: 12 },
});
