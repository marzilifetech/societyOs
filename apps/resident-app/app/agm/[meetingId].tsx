import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { formatWhen } from '@marzi/ui-core';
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
  Text,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import {
  canVote,
  CHOICES,
  choiceLabel,
  isClosed,
  MEETINGS_KEY,
  tally,
  type Choice,
  type Meeting,
  type Resolution,
} from '../../src/components/agm/agm';
import { api } from '../../src/lib/api';

const toList = () => router.replace('/agm');
const back = () => (router.canGoBack() ? router.back() : toList());

type Ballot = { resolution: Resolution; vote: Choice };

/**
 * One meeting's resolutions, each voted on once. The server takes one
 * ballot, so a vote is confirmed before it is sent. The count so far shows
 * only once you have voted or voting has closed, so it cannot sway a vote.
 */
export default function AgmMeetingScreen() {
  const { meetingId } = useLocalSearchParams<{ meetingId: string }>();
  const qc = useQueryClient();
  const toast = useToast();
  const ds = useDesignSystem();
  const [ballot, setBallot] = useState<Ballot | null>(null);

  // There is a single-meeting read, but the list is already loaded by now.
  const query = useQuery({
    queryKey: MEETINGS_KEY,
    queryFn: () => api.get<Meeting[]>('/agm/meetings'),
  });
  const meeting = query.data?.find((m) => m.id === meetingId);

  const cast = useMutation<unknown, Error, Ballot>({
    mutationFn: (b) => api.post(`/agm/resolutions/${b.resolution.id}/vote`, { vote: b.vote }),
    onSuccess: (_res, b) => {
      void qc.invalidateQueries({ queryKey: MEETINGS_KEY });
      toast.show({ tone: 'success', message: `Your vote is in: ${choiceLabel(b.vote)}.` });
    },
    onError: (err) => {
      void qc.invalidateQueries({ queryKey: MEETINGS_KEY });
      toast.show({
        tone: 'danger',
        message: `Not counted. ${err.message || 'Please try again.'}`,
      });
    },
  });

  if (!meeting) {
    let body;
    if (query.isPending) body = <Skeleton height={240} radius={radiusRoles.card} />;
    else if (query.isError) {
      body = (
        <ErrorState
          body="This meeting could not be loaded. Please try again."
          onRetry={() => void query.refetch()}
        />
      );
    } else {
      body = (
        <EmptyState
          icon="people-outline"
          title="This meeting is no longer listed"
          action={{ label: 'See all meetings', onPress: toList }}
        />
      );
    }
    return (
      <Screen header={<ScreenHeader variant="large" title="Meeting" onBack={back} />}>
        {body}
      </Screen>
    );
  }

  const now = new Date();
  const card = (r: Resolution, i: number) => {
    const closed = isClosed(r, meeting, now);
    const open = canVote(r, meeting, now);
    let deadline: string | null = null;
    if (closed) deadline = 'Voting has closed';
    else if (r.votingDeadline)
      deadline = `Voting closes ${formatWhen(new Date(r.votingDeadline), now)}`;
    return (
      <Card key={r.id} padding="lg" testID={`resolution-${r.id}`}>
        <Stack gap="sm">
          <Text variant="caption" tone="muted">
            {`Resolution ${i + 1}`}
          </Text>
          <Text variant="headline" accessibilityRole="header">
            {r.title}
          </Text>
          {r.description ? <Text variant="body">{r.description}</Text> : null}
          {deadline ? (
            <Text variant="caption" tone="muted">
              {deadline}
            </Text>
          ) : null}
          {r.myVote ? (
            <View style={styles.voted}>
              <Ionicons
                name="checkmark-circle"
                size={ds.sizes.iconSm}
                color={ds.tones.success.ink}
                accessibilityElementsHidden
                importantForAccessibility="no"
              />
              <Text variant="bodyStrong">{`You voted ${choiceLabel(r.myVote)}`}</Text>
            </View>
          ) : null}
          {open ? (
            <View style={styles.choices}>
              {CHOICES.map((c) => (
                <View key={c.value} style={styles.choice}>
                  <Button
                    tone="secondary"
                    icon={c.icon}
                    fullWidth
                    disabled={cast.isPending}
                    onPress={() => setBallot({ resolution: r, vote: c.value })}
                  >
                    {c.label}
                  </Button>
                </View>
              ))}
            </View>
          ) : null}
          {r.myVote || closed ? (
            <Text variant="body" tone="muted">
              {tally(r)}
            </Text>
          ) : null}
        </Stack>
      </Card>
    );
  };

  return (
    <Screen
      header={
        <ScreenHeader
          variant="large"
          title={meeting.title}
          subtitle={formatWhen(new Date(meeting.date), now)}
          onBack={back}
        />
      }
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      {meeting.resolutions.length === 0 ? (
        <EmptyState
          icon="document-text-outline"
          title="No resolutions yet"
          body="Resolutions to vote on will appear here when the committee adds them."
        />
      ) : (
        meeting.resolutions.map(card)
      )}
      <ConfirmDialog
        testID="vote-dialog"
        visible={ballot !== null}
        title={ballot ? `Vote ${choiceLabel(ballot.vote)}?` : ''}
        body={
          ballot ? `On “${ballot.resolution.title}”. Your vote cannot be changed once sent.` : ''
        }
        confirmLabel={ballot ? `Vote ${choiceLabel(ballot.vote)}` : 'Vote'}
        cancelLabel="Not yet"
        onConfirm={() => {
          if (ballot) cast.mutate(ballot);
          setBallot(null);
        }}
        onCancel={() => setBallot(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  voted: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  choices: { flexDirection: 'row', gap: 8 },
  choice: { flex: 1 },
});
