import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { formatWhen } from '@marzi/ui-core';
import {
  Badge,
  Banner,
  Button,
  Card,
  ChipGroup,
  ErrorState,
  Screen,
  ScreenHeader,
  Skeleton,
  Stack,
  StatusChip,
  SwitchRow,
  Text,
  TextField,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { RatingHint, StarPicker } from '../../src/components/common/StarPicker';
import {
  FEEDBACK_KEY,
  feedbackStatus,
  topicLabel,
  TOPICS,
  type FeedbackItem,
} from '../../src/components/feedback/feedback';
import { api } from '../../src/lib/api';

const back = () => (router.canGoBack() ? router.back() : router.replace('/settings'));

type Body = {
  category: string;
  subject: string;
  message: string;
  rating?: number;
  isAnonymous: boolean;
};

/**
 * Telling the society office something, then what became of it: where each
 * stands, and the office's reply, which was always sent and never shown.
 * Without a name, the office sees "Anonymous" — the server keeps the author
 * from the admin console.
 */
export default function FeedbackScreen() {
  const ds = useDesignSystem();
  const qc = useQueryClient();
  const toast = useToast();
  const [topic, setTopic] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [rating, setRating] = useState(0);
  const [anonymous, setAnonymous] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  const query = useQuery({
    queryKey: FEEDBACK_KEY,
    queryFn: () => api.get<FeedbackItem[]>('/feedback/my'),
  });

  const send = useMutation<unknown, Error, Body>({
    mutationFn: (body) => api.post('/feedback', body),
    onSuccess: () => {
      setTopic('');
      setSubject('');
      setMessage('');
      setRating(0);
      setAnonymous(false);
      setShowErrors(false);
      void qc.invalidateQueries({ queryKey: FEEDBACK_KEY });
      toast.show({ tone: 'success', message: 'Thank you. The office has your feedback.' });
    },
  });

  const errors = {
    topic: topic ? undefined : 'Choose a topic.',
    subject: subject.trim() ? undefined : 'Say what it is about.',
    message: message.trim() ? undefined : 'Write your feedback.',
  };

  const submit = () => {
    setShowErrors(true);
    if (errors.topic || errors.subject || errors.message) return;
    send.mutate({
      category: topic,
      subject: subject.trim(),
      message: message.trim(),
      ...(rating > 0 ? { rating } : {}),
      isAnonymous: anonymous,
    });
  };

  let history;
  if (query.isPending) {
    history = [1, 2].map((i) => <Skeleton key={i} height={96} radius={radiusRoles.card} />);
  } else if (query.isError && !query.data) {
    history = (
      <ErrorState
        body="Your earlier feedback could not be loaded."
        onRetry={() => void query.refetch()}
      />
    );
  } else if (query.data.length === 0) {
    history = (
      <Text variant="body" tone="muted">
        Nothing sent yet.
      </Text>
    );
  } else {
    const now = new Date();
    history = query.data.map((item) => {
      const status = feedbackStatus(item.status);
      return (
        <Card key={item.id} padding="lg">
          <Stack gap="xs">
            <View style={styles.head}>
              <Text variant="caption" tone="muted" style={styles.flex1}>
                {topicLabel(item.category)}
              </Text>
              <StatusChip tone={status.tone}>{status.label}</StatusChip>
            </View>
            <Text variant="bodyStrong">{item.subject}</Text>
            <Text variant="caption" tone="muted">
              {`Sent ${formatWhen(new Date(item.submittedAt), now)}`}
            </Text>
            {item.isAnonymous ? (
              <View style={styles.badge}>
                <Badge tone="neutral">Sent without your name</Badge>
              </View>
            ) : null}
            {item.adminReply ? (
              <View style={[styles.reply, { backgroundColor: ds.colors.band }]}>
                <Text variant="label" tone="muted">
                  The office replied
                </Text>
                <Text variant="body" selectable>
                  {item.adminReply}
                </Text>
              </View>
            ) : null}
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
          title="Feedback"
          subtitle="Tell the society office what is working, and what is not."
          onBack={back}
        />
      }
      footer={
        <Button
          icon="send"
          fullWidth
          loading={send.isPending}
          disabled={send.isPending}
          onPress={submit}
        >
          Send feedback
        </Button>
      }
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      <Stack gap="sm">
        <Text variant="headline" accessibilityRole="header">
          Topic
        </Text>
        <ChipGroup
          accessibilityLabel="Topic"
          options={TOPICS}
          value={topic ? [topic] : []}
          onChange={(next) => next[0] && setTopic(next[0])}
        />
        {showErrors && errors.topic ? (
          <Text variant="caption" tone="destructive">
            {errors.topic}
          </Text>
        ) : null}
      </Stack>
      <TextField
        label="What is it about?"
        value={subject}
        onChangeText={setSubject}
        placeholder="Lift lobby cleaning"
        maxLength={150}
        error={showErrors ? errors.subject : undefined}
      />
      <TextField
        label="Your feedback"
        value={message}
        onChangeText={setMessage}
        placeholder="What happened, and what would make it better"
        multiline
        lines={5}
        maxLength={4000}
        error={showErrors ? errors.message : undefined}
      />
      <Stack gap="sm" align="center">
        <Text variant="bodyStrong">How is the society doing? (optional)</Text>
        <StarPicker value={rating} onChange={setRating} />
        <RatingHint rating={rating} showErrors={false} />
      </Stack>
      <SwitchRow
        label="Send without my name"
        description="The office will see it as from a resident, not from you."
        value={anonymous}
        onValueChange={setAnonymous}
      />
      {send.isError ? (
        <Banner
          tone="danger"
          title="Not sent"
          body={`${send.error.message || 'Something went wrong.'} Please try again.`}
        />
      ) : null}

      <Text variant="headline" accessibilityRole="header" style={styles.section}>
        What you have sent
      </Text>
      {history}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex1: { flex: 1 },
  badge: { flexDirection: 'row' },
  reply: { borderRadius: radiusRoles.control, padding: 12, gap: 4, marginTop: 4 },
  section: { marginTop: 16 },
});
