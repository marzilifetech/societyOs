import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { plural } from '@marzi/ui-core';
import {
  Badge,
  Button,
  Card,
  StatusChip,
  Tappable,
  Text,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { api } from '../../lib/api';
import { closesIn, pollResults, type Poll } from '../../lib/notice-board';

type VoteError = Error & { status?: number; code?: string };

function Choice({
  label,
  selected,
  disabled,
  onPress,
}: {
  label: string;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const ds = useDesignSystem();
  // The chosen answer's outline is heavier, so the choice shows without colour.
  const outline = selected ? 2 : 1;
  return (
    <Tappable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled }}
      style={[
        styles.choice,
        {
          minHeight: ds.sizes.touchTarget,
          borderRadius: radiusRoles.control,
          borderWidth: outline,
          borderColor: selected ? ds.colors.primary : ds.colors['border-strong'],
          backgroundColor: selected ? ds.colors.band : ds.colors.card,
        },
      ]}
    >
      <Ionicons
        name={selected ? 'radio-button-on' : 'radio-button-off'}
        size={ds.sizes.iconMd}
        color={selected ? ds.colors['primary-ink'] : ds.colors['muted-foreground']}
        accessibilityElementsHidden
        importantForAccessibility="no"
      />
      <Text variant={selected ? 'bodyStrong' : 'body'} style={styles.choiceText}>
        {label}
      </Text>
    </Tappable>
  );
}

function Result({
  label,
  votes,
  percent,
  mine,
}: {
  label: string;
  votes: number;
  percent: number;
  mine: boolean;
}) {
  const ds = useDesignSystem();
  return (
    <View
      accessible
      accessibilityLabel={`${label}: ${plural(votes, 'vote')}, ${percent}%${mine ? ', your vote' : ''}`}
      style={styles.result}
    >
      <View style={styles.resultLine}>
        <Text variant={mine ? 'bodyStrong' : 'body'} style={styles.choiceText}>
          {label}
          {mine ? ' (your vote)' : ''}
        </Text>
        <Text variant="bodyStrong">{`${percent}%`}</Text>
      </View>
      <View style={[styles.track, { backgroundColor: ds.colors.muted }]}>
        <View
          style={[
            styles.fill,
            {
              width: `${percent}%`,
              backgroundColor: mine ? ds.colors.primary : ds.colors['border-strong'],
            },
          ]}
        />
      </View>
    </View>
  );
}

/**
 * An open poll. Choose one answer, submit it once; then see how the society
 * has voted so far. The server answers 410 POLL_CLOSED when voting ended
 * while the board was open.
 */
export function PollCard({ poll }: { poll: Poll }) {
  const ds = useDesignSystem();
  const qc = useQueryClient();
  const toast = useToast();
  const [selectedId, setSelectedId] = useState<string | null>(poll.votedOptionId);
  const [votedId, setVotedId] = useState<string | null>(poll.votedOptionId);
  const myVote = poll.votedOptionId ?? votedId;
  // Until the refetch lands, the counts are from before this vote: add it, so
  // the resident never sees a result that leaves their own vote out.
  const counted =
    poll.votedOptionId == null && votedId
      ? {
          totalVotes: poll.totalVotes + 1,
          options: poll.options.map((o) => (o.id === votedId ? { ...o, votes: o.votes + 1 } : o)),
        }
      : poll;

  const vote = useMutation<unknown, VoteError, string>({
    mutationFn: (optionId) => api.post(`/notices/polls/${poll.id}/vote`, { optionId }),
    // The response is the vote row, not the poll: refetch for fresh counts.
    onSuccess: (_data, optionId) => {
      setVotedId(optionId);
      void qc.invalidateQueries({ queryKey: ['polls'] });
    },
    onError: (err) => {
      if (err.status === 410 || err.code === 'POLL_CLOSED') {
        void qc.invalidateQueries({ queryKey: ['polls'] });
      }
      toast.show({
        message: `Your vote wasn’t submitted. ${err.message || 'Please try again.'}`,
        tone: 'danger',
      });
    },
  });

  const submit = () => {
    if (!selectedId || myVote || vote.isPending) return;
    vote.mutate(selectedId);
  };

  const meta = [closesIn(poll.closesAt), plural(poll.totalVotes, 'vote')]
    .filter(Boolean)
    .join(' · ');

  return (
    <Card padding="lg">
      <View style={{ gap: ds.sizes.sectionGap }}>
        <View style={styles.top}>
          <Badge tone="progress">Open poll</Badge>
          <Text variant="title3" accessibilityRole="header">
            {poll.question}
          </Text>
          {meta ? (
            <Text variant="caption" tone="muted">
              {meta}
            </Text>
          ) : null}
        </View>

        {myVote ? (
          <>
            <View style={styles.list}>
              {pollResults(counted).map((o) => (
                <Result
                  key={o.id}
                  label={o.label}
                  votes={o.votes}
                  percent={o.percent}
                  mine={o.id === myVote}
                />
              ))}
            </View>
            <StatusChip tone="success">Vote submitted</StatusChip>
          </>
        ) : (
          <>
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel={poll.question}
              style={styles.list}
            >
              {poll.options.map((o) => (
                <Choice
                  key={o.id}
                  label={o.label}
                  selected={selectedId === o.id}
                  disabled={vote.isPending}
                  onPress={() => setSelectedId(o.id)}
                />
              ))}
            </View>
            {selectedId ? null : (
              <Text variant="caption" tone="muted">
                Choose one answer, then submit.
              </Text>
            )}
            <Button
              fullWidth
              onPress={submit}
              disabled={!selectedId || vote.isPending}
              loading={vote.isPending}
            >
              Submit my vote
            </Button>
          </>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  top: { gap: 8 },
  list: { gap: 10 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  choiceText: { flex: 1 },
  result: { gap: 6 },
  resultLine: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  track: { height: 8, borderRadius: 9999, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 9999 },
});
