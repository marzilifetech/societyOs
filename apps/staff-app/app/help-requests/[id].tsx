import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Banner,
  Button,
  Card,
  ConfirmDialog,
  Text,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { flatLabel } from '@societyos/api-client';
import { swallow } from '@societyos/mobile-core';

import { QueryScreen } from '../../src/components/QueryScreen';
import { AppHeader } from '../../src/components/ui/AppHeader';
import { api } from '../../src/lib/api';
import {
  HELP_REQUESTS_KEY,
  fetchHelpRequest,
  helpRequestKey,
  helpTypeLabel,
  isUnclaimed,
  type HelpRequestRow,
} from '../../src/lib/help-requests';

type Action = 'accept' | 'decline' | 'start';

export default function HelpRequestDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useQuery({
    queryKey: helpRequestKey(id),
    queryFn: () => fetchHelpRequest(id),
    enabled: !!id,
  });

  return (
    <QueryScreen query={query} title="Help request">
      {(r) => <HelpRequestDetail id={id} request={r} />}
    </QueryScreen>
  );
}

function HelpRequestDetail({ id, request: r }: { id: string; request: HelpRequestRow }) {
  const ds = useDesignSystem();
  const toast = useToast();
  const qc = useQueryClient();
  const [confirmDecline, setConfirmDecline] = useState(false);

  const act = useMutation({
    mutationFn: (action: Action) => {
      const base = `/staff/help-requests/${encodeURIComponent(id)}`;
      if (action === 'start') return api.patch(`${base}/status`, { status: 'IN_PROGRESS' });
      return api.post(`${base}/${action}`, {});
    },
    onSuccess: (_d, action) => {
      void swallow(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
      void qc.invalidateQueries({ queryKey: HELP_REQUESTS_KEY });
      if (action === 'decline') {
        toast.show({ message: 'Handed back to the team', tone: 'neutral' });
        router.back();
        return;
      }
      void qc.invalidateQueries({ queryKey: helpRequestKey(id) });
    },
    onError: (err: unknown) =>
      toast.show({
        message: `Not saved. ${err instanceof Error && err.message ? err.message : 'Please try again.'}`,
        tone: 'danger',
      }),
  });

  const name = r.resident?.user?.name ?? 'Resident';
  const phone = r.resident?.user?.phone;
  const flat = flatLabel(r.resident?.flat);
  const open = isUnclaimed(r);
  const mine = !!r.assignedStaffId;
  const busy = act.isPending;
  const canStart = mine && (r.status === 'ASSIGNED' || r.status === 'ACCEPTED');
  const inProgress = mine && r.status === 'IN_PROGRESS';
  const done = r.status === 'COMPLETED';

  return (
    <SafeAreaView
      testID="staff-help-request"
      edges={['top']}
      style={[styles.fill, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <AppHeader title="Help request" />
      <ScrollView
        style={styles.fill}
        contentContainerStyle={{ padding: ds.sizes.screenPadding, gap: ds.sizes.sectionGap }}
      >
        <Card padding="lg">
          <View style={styles.gap}>
            <Text variant="overline" tone="muted">
              {helpTypeLabel(r.type)}
            </Text>
            <Text variant="title3">
              {name}
              {flat ? ` · Flat ${flat}` : ''}
            </Text>
            <Text variant="body">{r.description}</Text>
            <Text variant="caption" tone="muted">
              Requested {new Date(r.createdAt).toLocaleString('en-IN')}
            </Text>
            {phone && mine ? (
              <Button
                tone="secondary"
                fullWidth
                icon="call"
                onPress={() => void Linking.openURL(`tel:${phone}`)}
                accessibilityLabel={`Call ${name}`}
              >
                Call {name}
              </Button>
            ) : null}
          </View>
        </Card>

        {done ? <Banner tone="success" title="Completed" /> : null}

        {!done ? (
          <View style={styles.gap}>
            {open ? (
              <Button
                size="lg"
                fullWidth
                icon="hand-left"
                loading={busy}
                onPress={() => act.mutate('accept')}
              >
                I’ll do it
              </Button>
            ) : null}
            {canStart ? (
              <Button
                size="lg"
                fullWidth
                icon="play"
                loading={busy}
                onPress={() => act.mutate('start')}
              >
                Start now
              </Button>
            ) : null}
            {inProgress ? (
              <Button
                size="lg"
                fullWidth
                icon="checkmark-done"
                onPress={() => router.push(`/help-requests/${r.id}/complete` as never)}
              >
                Mark complete
              </Button>
            ) : null}
            {mine ? (
              <>
                <Button
                  tone="outline"
                  fullWidth
                  disabled={busy}
                  onPress={() => setConfirmDecline(true)}
                >
                  Give it back
                </Button>
                <Text variant="caption" tone="muted" style={styles.centredText}>
                  Can’t do this one? It goes back to the team for someone else.
                </Text>
              </>
            ) : null}
          </View>
        ) : null}
      </ScrollView>

      <ConfirmDialog
        visible={confirmDecline}
        title="Give this request back?"
        body="It goes back to the team, and someone else can take it."
        confirmLabel="Give it back"
        destructive
        testID="decline-dialog"
        onConfirm={() => {
          setConfirmDecline(false);
          act.mutate('decline');
        }}
        onCancel={() => setConfirmDecline(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  gap: { gap: 12 },
  centredText: { textAlign: 'center' },
});
