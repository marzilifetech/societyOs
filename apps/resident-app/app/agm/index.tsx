import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { formatWhen, plural } from '@marzi/ui-core';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  Screen,
  ScreenHeader,
  Skeleton,
  Stack,
  StatusChip,
  Text,
} from '@marzi/ui-native';

import {
  canVote,
  MEETINGS_KEY,
  meetingStatus,
  meetingSummary,
  type Meeting,
} from '../../src/components/agm/agm';
import { api } from '../../src/lib/api';

const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

/** The society's general-body meetings, and which resolutions still need your vote. */
export default function AgmScreen() {
  const query = useQuery({
    queryKey: MEETINGS_KEY,
    queryFn: () => api.get<Meeting[]>('/agm/meetings'),
  });

  let body;
  if (query.isPending) {
    body = [1, 2].map((i) => <Skeleton key={i} height={160} radius={radiusRoles.card} />);
  } else if (query.isError && !query.data) {
    body = (
      <ErrorState
        body="The society’s meetings could not be loaded. Please try again."
        onRetry={() => void query.refetch()}
      />
    );
  } else if (query.data.length === 0) {
    body = (
      <EmptyState
        icon="people-outline"
        title="No meetings yet"
        body="When the society calls a general-body meeting, it will appear here."
      />
    );
  } else {
    const now = new Date();
    body = query.data.map((m) => {
      const status = meetingStatus(m.status);
      const waiting = m.resolutions.filter((r) => canVote(r, m, now)).length;
      const open = () => router.push(`/agm/${m.id}`);
      return (
        <Card key={m.id} padding="lg">
          <Stack gap="sm">
            <View style={styles.head}>
              <Text variant="headline" style={styles.flex1}>
                {m.title}
              </Text>
              <StatusChip tone={status.tone}>{status.label}</StatusChip>
            </View>
            <Text variant="body" tone="muted">
              {formatWhen(new Date(m.date), now)}
            </Text>
            {m.resolutions.length > 0 ? (
              <Text variant="caption" tone="muted">
                {meetingSummary(m, now)}
              </Text>
            ) : null}
            {waiting > 0 ? (
              <Button icon="checkbox-outline" fullWidth onPress={open}>
                {`Vote on ${plural(waiting, 'resolution')}`}
              </Button>
            ) : (
              <Button tone="secondary" fullWidth onPress={open}>
                See the meeting
              </Button>
            )}
          </Stack>
        </Card>
      );
    });
  }

  return (
    <Screen
      header={
        <ScreenHeader
          variant="large"
          title="Meetings"
          subtitle="General-body meetings and their resolutions."
          onBack={back}
        />
      }
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex1: { flex: 1 },
});
