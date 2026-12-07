import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { failedMessage } from '@marzi/ui-core';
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
  useToast,
} from '@marzi/ui-native';

import {
  isOpen,
  sentWhen,
  SOS_HISTORY_KEY,
  sosDetail,
  sosStatus,
  type SosHistoryItem,
} from '../../src/components/sos/history';
import { api } from '../../src/lib/api';

// Opened from the SOS screen, or cold from a "Your SOS is closed" push.
const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)'));
// Back to an SOS screen already in the stack, or to a fresh one.
const toSos = () => router.dismissTo('/medical/sos');

/**
 * Every alert the resident has sent, open ones first. The SOS screen forgets
 * an alert once it is left, so an alert still open is closed from here, after
 * asking. Statuses are words: "Help on the way" was shown as "Active".
 */
export default function SosHistoryScreen() {
  const qc = useQueryClient();
  const toast = useToast();
  const [closing, setClosing] = useState<SosHistoryItem | null>(null);

  const query = useQuery({
    queryKey: SOS_HISTORY_KEY,
    queryFn: () => api.get<SosHistoryItem[]>('/sos/history'),
  });

  const close = useMutation<unknown, Error, SosHistoryItem>({
    mutationFn: (a) => api.patch(`/sos/${a.id}/resolve`, {}),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: SOS_HISTORY_KEY });
      toast.show({ tone: 'success', message: 'Alert closed. Security can see you are safe.' });
    },
    onError: (err) => toast.show({ tone: 'danger', message: failedMessage('Not closed', err) }),
  });

  const card = (a: SosHistoryItem) => {
    const status = sosStatus(a.status);
    const when = sentWhen(a);
    const detail = sosDetail(a);
    return (
      <Card key={a.id} padding="lg">
        <Stack gap="sm">
          <View style={styles.head}>
            <Text variant="bodyStrong" style={styles.flex1}>
              {when}
            </Text>
            <StatusChip tone={status.tone}>{status.label}</StatusChip>
          </View>
          {detail ? (
            <Text variant="body" tone="muted">
              {detail}
            </Text>
          ) : null}
          {a.note ? <Text variant="body">{a.note}</Text> : null}
          {isOpen(a) ? (
            <Button
              tone="outline"
              icon="checkmark-circle-outline"
              fullWidth
              accessibilityLabel={`I’m safe, close the alert sent ${when}`}
              loading={close.isPending && close.variables?.id === a.id}
              disabled={close.isPending}
              onPress={() => setClosing(a)}
            >
              I’m safe — close this alert
            </Button>
          ) : null}
        </Stack>
      </Card>
    );
  };

  let body;
  if (query.isPending) {
    body = [1, 2].map((i) => <Skeleton key={i} height={96} radius={radiusRoles.card} />);
  } else if (query.isError && !query.data) {
    body = (
      <ErrorState
        body="Your SOS history could not be loaded."
        onRetry={() => void query.refetch()}
      />
    );
  } else if (query.data.length === 0) {
    body = (
      <EmptyState
        icon="shield-checkmark-outline"
        title="No alerts sent"
        body="If you ever send an SOS, it will be listed here."
      />
    );
  } else {
    const open = query.data.filter(isOpen);
    const earlier = query.data.filter((a) => !isOpen(a));
    body = (
      <>
        {open.length > 0 ? (
          <Stack gap="sm" testID="sos-open">
            <Text variant="headline" accessibilityRole="header">
              Still open
            </Text>
            {open.map(card)}
          </Stack>
        ) : null}
        {earlier.length > 0 ? (
          <Stack gap="sm" testID="sos-earlier">
            <Text variant="headline" accessibilityRole="header">
              Earlier
            </Text>
            {earlier.map(card)}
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
          title="SOS history"
          subtitle="Alerts you have sent, newest first."
          onBack={back}
        />
      }
      footer={
        <Button tone="outline" icon="alert-circle-outline" fullWidth onPress={toSos}>
          Go to SOS
        </Button>
      }
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      {body}
      <ConfirmDialog
        testID="close-sos-dialog"
        visible={closing !== null}
        title="Close this alert?"
        body="Security will see that you are safe. Send a new SOS if you need help again."
        confirmLabel="Close alert"
        cancelLabel="Keep it open"
        onConfirm={() => {
          if (closing) close.mutate(closing);
          setClosing(null);
        }}
        onCancel={() => setClosing(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex1: { flex: 1 },
});
