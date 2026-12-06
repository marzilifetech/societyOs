import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Banner,
  Button,
  Card,
  Screen,
  ScreenHeader,
  Stack,
  Tappable,
  Text,
  TextField,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { api } from '../../src/lib/api';

const STAR_WORDS = ['Poor', 'Fair', 'Good', 'Very good', 'Excellent'] as const;
const MAX_REVIEW = 500;

const back = () => (router.canGoBack() ? router.back() : router.replace('/canteen'));

/** Five stars as a radio group: each says its number and meaning, and whether it is chosen. */
function StarPicker({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const ds = useDesignSystem();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Your rating" style={styles.stars}>
      {STAR_WORDS.map((word, i) => {
        const n = i + 1;
        return (
          <Tappable
            key={word}
            accessibilityRole="radio"
            accessibilityLabel={`${n} ${n === 1 ? 'star' : 'stars'}, ${word}`}
            accessibilityState={{ checked: value === n }}
            onPress={() => onChange(n)}
            style={[
              styles.star,
              { minWidth: ds.sizes.touchTarget, minHeight: ds.sizes.touchTarget },
            ]}
          >
            <Ionicons
              name={n <= value ? 'star' : 'star-outline'}
              size={40}
              color={n <= value ? ds.tones.warning.ink : ds.colors['muted-foreground']}
            />
          </Tappable>
        );
      })}
    </View>
  );
}

/** The chosen star's meaning, or what to do. */
function RatingHint({ rating, showErrors }: { rating: number; showErrors: boolean }) {
  if (rating > 0) return <Text variant="bodyStrong">{STAR_WORDS[rating - 1]}</Text>;
  if (showErrors) {
    return (
      <Text variant="body" tone="destructive">
        Choose a rating first.
      </Text>
    );
  }
  return (
    <Text variant="body" tone="muted">
      Tap a star to rate.
    </Text>
  );
}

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

const styles = StyleSheet.create({
  stars: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap' },
  star: { alignItems: 'center', justifyContent: 'center' },
});
