import { useMutation, useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import {
  Banner,
  Button,
  Card,
  Screen,
  ScreenHeader,
  Stack,
  Text,
  TextField,
  useToast,
} from '@marzi/ui-native';

import { RatingHint, StarPicker } from '../../../src/components/common/StarPicker';
import { api } from '../../../src/lib/api';
import type { SocietyEvent } from '../../../src/lib/events';

type Body = { rating: number; comment?: string };

/**
 * How an event went: one rating and, if wanted, a few words. The four
 * ratings asked for before were three too many — the server keeps the
 * overall one only.
 */
export default function EventFeedbackScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [showErrors, setShowErrors] = useState(false);

  const done = () => (router.canGoBack() ? router.back() : router.replace(`/events/${id}`));

  // Usually already loaded by the event's own page: the title, for context.
  const event = useQuery<SocietyEvent>({
    queryKey: ['event', id],
    queryFn: () => api.get<SocietyEvent>(`/events/${id}`),
    enabled: !!id,
  });

  const send = useMutation<unknown, Error, Body>({
    mutationFn: (body) => api.post(`/events/${id}/feedback`, body),
    onSuccess: () => {
      toast.show({ tone: 'success', message: 'Thank you for your feedback.' });
      done();
    },
  });

  const submit = () => {
    setShowErrors(true);
    if (rating === 0) return;
    const words = comment.trim();
    send.mutate({ rating, ...(words ? { comment: words } : {}) });
  };

  return (
    <Screen
      header={
        <ScreenHeader
          variant="large"
          title="How was it?"
          subtitle={event.data?.title}
          onBack={done}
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
    >
      <Card padding="lg">
        <Stack gap="sm" align="center">
          <Text variant="headline" accessibilityRole="header">
            Your rating
          </Text>
          <StarPicker
            value={rating}
            onChange={(n) => {
              setRating(n);
              setShowErrors(false);
            }}
          />
          <RatingHint rating={rating} showErrors={showErrors} />
        </Stack>
      </Card>
      <TextField
        label="Anything to add? (optional)"
        value={comment}
        onChangeText={setComment}
        placeholder="What you enjoyed, or what would make the next one better"
        multiline
        lines={4}
        maxLength={1000}
      />
      {send.isError ? (
        <Banner
          tone="danger"
          title="Not sent"
          body={`${send.error.message || 'Something went wrong.'} Please try again.`}
        />
      ) : null}
    </Screen>
  );
}
