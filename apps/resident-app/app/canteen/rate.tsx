import { useMutation, useQueryClient } from '@tanstack/react-query';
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

import { RatingHint, StarPicker } from '../../src/components/common/StarPicker';
import { api } from '../../src/lib/api';

const MAX_REVIEW = 500;

const back = () => (router.canGoBack() ? router.back() : router.replace('/canteen'));

/**
 * Rating a canteen dish. Submit asks for a star rather than sitting disabled;
 * a saved rating says so and goes back to the dish, which now shows it,
 * instead of a "Thanks" page with its own Done.
 */
export default function RateDishScreen() {
  const { dishId } = useLocalSearchParams<{ dishId: string }>();
  const qc = useQueryClient();
  const toast = useToast();
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState('');
  const [showErrors, setShowErrors] = useState(false);

  const save = useMutation<unknown, Error, { rating: number; comment?: string }>({
    mutationFn: (body) => api.post(`/canteen/dishes/${dishId}/rate`, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['dish', dishId] });
      toast.show({ tone: 'success', message: 'Thank you. Your rating is saved.' });
      back();
    },
  });

  const submit = () => {
    setShowErrors(true);
    if (rating === 0) return;
    const comment = review.trim();
    save.mutate(comment ? { rating, comment } : { rating });
  };

  return (
    <Screen
      header={<ScreenHeader variant="large" title="Rate this dish" onBack={back} />}
      footer={
        <Button
          icon="checkmark"
          fullWidth
          loading={save.isPending}
          disabled={save.isPending}
          onPress={submit}
        >
          Submit rating
        </Button>
      }
    >
      <Card>
        <Stack gap="sm" align="center">
          <Text variant="headline">How was it?</Text>
          <StarPicker value={rating} onChange={setRating} />
          <RatingHint rating={rating} showErrors={showErrors} />
        </Stack>
      </Card>

      <TextField
        label="Your review (optional)"
        value={review}
        onChangeText={setReview}
        placeholder="What did you like, or what could be better?"
        multiline
        lines={4}
        maxLength={MAX_REVIEW}
      />

      {save.isError ? (
        <Banner
          tone="danger"
          title="Not saved"
          body={`${save.error.message || 'Something went wrong.'} Please try again.`}
        />
      ) : null}

      <Text variant="caption" tone="muted">
        Other residents can see your name, rating and review. Rating this dish again replaces your
        earlier rating.
      </Text>
    </Screen>
  );
}
