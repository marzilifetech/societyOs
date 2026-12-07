import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, Linking, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles, shadows } from '@marzi/tokens/native';
import { timeAgo } from '@marzi/ui-core';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Skeleton,
  StatusChip,
  Text,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { ErrorCard } from '../../src/components/ErrorCard';
import { AppHeader } from '../../src/components/ui/AppHeader';
import { useLiveRefresh } from '../../src/hooks/useLiveRefresh';
import { api } from '../../src/lib/api';
import { SOS_ACTIVE_KEY, fetchActiveSos, flatLabel, type SosAlertRow } from '../../src/lib/sos';
import { useAuthStore } from '../../src/store/auth.store';

/**
 * Open SOS alerts for the society, for guards and other responders.
 *
 * This is where an SOS push lands. It used to open the help-request list,
 * which never contains SOS alerts: guards tapped an emergency notification
 * and got an empty screen, and no staff screen could acknowledge an alert.
 *
 * Refreshes the moment the server announces a new or changed alert
 * (`sos:new` on the realtime connection), with a 60 s poll in case the
 * connection has dropped; the alert a push pointed at (`?focus=`) is pinned
 * to the top.
 */
export default function SosAlertsScreen() {
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const ds = useDesignSystem();
  const toast = useToast();
  const myId = useAuthStore((s) => s.user?.id);
  const qc = useQueryClient();
  const [resolving, setResolving] = useState<string | null>(null);

  const {
    data = [],
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: SOS_ACTIVE_KEY,
    queryFn: fetchActiveSos,
    refetchInterval: 60_000,
  });
  useLiveRefresh('sos:new', SOS_ACTIVE_KEY);

  const alerts = focus
    ? [...data].sort((a, b) => Number(b.id === focus) - Number(a.id === focus))
    : data;

  const act = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'acknowledge' | 'resolve' }) =>
      api.patch(`/sos/${encodeURIComponent(id)}/${action}`, {}),
    onSuccess: (_res, { action }) =>
      toast.show({
        message: action === 'resolve' ? 'Alert closed' : 'The team can see you are responding',
        tone: 'success',
      }),
    onSettled: () => qc.invalidateQueries({ queryKey: SOS_ACTIVE_KEY }),
    onError: (err: unknown) =>
      toast.show({
        message: `Not saved. ${err instanceof Error ? err.message : 'Please try again.'}`,
        tone: 'danger',
      }),
  });

  let body;
  if (isError) {
    body = (
      <ErrorCard
        message="Couldn’t load SOS alerts."
        detail={error instanceof Error ? error.message : undefined}
        onRetry={() => void refetch()}
      />
    );
  } else if (isLoading) {
    body = (
      <View style={[styles.gap, { padding: ds.sizes.screenPadding }]}>
        <Skeleton height={220} radius={radiusRoles.card} />
      </View>
    );
  } else {
    body = (
      <FlatList
        data={alerts}
        keyExtractor={(a) => a.id}
        contentContainerStyle={[styles.list, { padding: ds.sizes.screenPadding }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
            tintColor={ds.colors['primary-ink']}
            colors={[ds.colors['primary-ink']]}
          />
        }
        ListEmptyComponent={
          <EmptyState
            icon="shield-checkmark-outline"
            title="No open SOS alerts"
            body="You’ll get an alarm notification the moment anyone raises one."
          />
        }
        renderItem={({ item }) => (
          <SosAlertCard
            alert={item}
            focused={item.id === focus}
            mine={item.acknowledgedBy === myId}
            busy={act.isPending && act.variables?.id === item.id}
            onAcknowledge={() => act.mutate({ id: item.id, action: 'acknowledge' })}
            onResolve={() => setResolving(item.id)}
          />
        )}
      />
    );
  }

  return (
    <SafeAreaView
      testID="staff-sos-alerts"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <AppHeader title="Active SOS alerts" subtitle="Respond to emergencies in your society" />
      {body}
      <ConfirmDialog
        visible={!!resolving}
        title="Close this alert?"
        body="Only close it once the person is safe."
        confirmLabel="Close alert"
        destructive
        testID="resolve-dialog"
        onConfirm={() => {
          if (resolving) act.mutate({ id: resolving, action: 'resolve' });
          setResolving(null);
        }}
        onCancel={() => setResolving(null)}
      />
    </SafeAreaView>
  );
}

function SosAlertCard({
  alert,
  focused,
  mine,
  busy,
  onAcknowledge,
  onResolve,
}: {
  alert: SosAlertRow;
  focused: boolean;
  mine: boolean;
  busy: boolean;
  onAcknowledge: () => void;
  onResolve: () => void;
}) {
  const ds = useDesignSystem();
  const person = alert.resident;
  const flat = flatLabel(alert);
  const isStaff = person?.role === 'STAFF' || !!person?.staffMember;
  const hasLocation = alert.lat != null && alert.lng != null;
  const active = alert.status === 'ACTIVE';
  const name = person?.name ?? 'Unknown person';

  let who = 'Resident';
  if (isStaff) {
    const role = person?.staffMember?.designation;
    who = role ? `Staff · ${role}` : 'Staff';
  } else if (flat) {
    who = `Flat ${flat}`;
  }

  let edge: string = ds.colors['card-border'];
  if (active) edge = ds.tones.danger.border;
  if (focused) edge = ds.colors.destructive;

  return (
    <View
      style={[
        styles.card,
        shadows.card,
        focused ? styles.focused : null,
        { backgroundColor: ds.colors.card, borderColor: edge, padding: ds.sizes.cardPadding },
      ]}
    >
      <View style={styles.between}>
        {active ? (
          <View style={[styles.pill, { backgroundColor: ds.colors.destructive }]}>
            <Text
              variant="caption"
              weight={700}
              style={{ color: ds.colors['destructive-foreground'] }}
            >
              Needs help
            </Text>
          </View>
        ) : (
          <StatusChip tone="progress">
            {mine ? 'You are responding' : 'Someone is responding'}
          </StatusChip>
        )}
        {/* An alert from yesterday read "1440 min ago". */}
        <Text variant="caption" tone="muted">
          {timeAgo(alert.createdAt)}
        </Text>
      </View>

      <View style={styles.gapTight}>
        <Text variant="title3">{name}</Text>
        <Text variant="body" tone="muted">
          {who}
        </Text>
      </View>

      {alert.note ? (
        <View
          style={[
            styles.note,
            { backgroundColor: ds.tones.warning.surface, borderRadius: radiusRoles.control },
          ]}
        >
          <Text variant="body">{alert.note}</Text>
        </View>
      ) : null}

      {person?.phone || hasLocation ? (
        <View style={styles.row}>
          {person?.phone ? (
            <View style={styles.flex1}>
              <Button
                tone="secondary"
                fullWidth
                icon="call"
                onPress={() => void Linking.openURL(`tel:${person.phone}`)}
                accessibilityLabel={`Call ${name}`}
              >
                Call
              </Button>
            </View>
          ) : null}
          {hasLocation ? (
            <View style={styles.flex1}>
              <Button
                tone="outline"
                fullWidth
                icon="navigate"
                onPress={() =>
                  void Linking.openURL(
                    `https://www.google.com/maps/search/?api=1&query=${alert.lat},${alert.lng}`,
                  )
                }
                accessibilityLabel={`Directions to ${name}`}
              >
                Directions
              </Button>
            </View>
          ) : null}
        </View>
      ) : null}

      {active ? (
        <Button tone="destructive" size="lg" fullWidth onPress={onAcknowledge} loading={busy}>
          I’m responding
        </Button>
      ) : (
        <Button
          tone="outline"
          size="lg"
          fullWidth
          icon="shield-checkmark-outline"
          onPress={onResolve}
          loading={busy}
          accessibilityLabel="Mark safe and close"
        >
          Mark safe, close alert
        </Button>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flex1: { flex: 1 },
  list: { gap: 12, flexGrow: 1 },
  gap: { gap: 12 },
  gapTight: { gap: 2 },
  card: { gap: 12, borderWidth: 1, borderRadius: radiusRoles.card },
  focused: { borderWidth: 2 },
  row: { flexDirection: 'row', gap: 12 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pill: { borderRadius: radiusRoles.pill, paddingHorizontal: 10, paddingVertical: 4 },
  note: { padding: 12 },
});
