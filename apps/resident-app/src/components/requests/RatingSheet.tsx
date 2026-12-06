import { Ionicons } from '@expo/vector-icons';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Banner,
  BottomSheet,
  Button,
  Tappable,
  TextField,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

type Rating = { rating: number; comment?: string };

/**
 * Rate something finished: five stars a screen reader can choose between
 * ("4 stars", checked), optional comments, Send. A failure is said inside
 * the sheet, which stays open with the stars chosen; success closes it and
 * thanks the resident in a toast.
 */
export function RatingSheet({
  visible,
  title,
  onClose,
  send,
  onSent,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  /** Posts the rating; the caller knows the endpoint and the body's shape. */
  send: (rating: Rating) => Promise<unknown>;
  onSent: () => void;
}) {
  const ds = useDesignSystem();
  const toast = useToast();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');

  const rate = useMutation<unknown, Error, Rating>({
    mutationFn: send,
    onSuccess: () => {
      onSent();
      onClose();
      toast.show({
        tone: 'success',
        message: 'Thank you for rating. It helps the society improve.',
      });
    },
  });

  const submit = () => {
    if (!stars) return;
    rate.mutate({ rating: stars, ...(comment.trim() ? { comment: comment.trim() } : {}) });
  };

  return (
    <BottomSheet
      testID="rating-sheet"
      visible={visible}
      title={title}
      onClose={onClose}
      closeLabel="Not now"
    >
      <View style={styles.sheet}>
        <View accessibilityRole="radiogroup" style={styles.stars}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Tappable
              key={n}
              accessibilityRole="radio"
              accessibilityLabel={n === 1 ? '1 star' : `${n} stars`}
              accessibilityState={{ checked: stars === n }}
              onPress={() => setStars(n)}
              style={styles.star}
            >
              <Ionicons
                name={n <= stars ? 'star' : 'star-outline'}
                size={36}
                color={n <= stars ? ds.tones.warning.ink : ds.colors['muted-foreground']}
              />
            </Tappable>
          ))}
        </View>
        <TextField
          label="Comments (optional)"
          value={comment}
          onChangeText={setComment}
          multiline
          maxLength={500}
        />
        {rate.isError ? <Banner tone="danger" title="Not sent" body={rate.error.message} /> : null}
        <Button
          fullWidth
          loading={rate.isPending}
          disabled={!stars || rate.isPending}
          onPress={submit}
        >
          Send rating
        </Button>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: 16 },
  stars: { flexDirection: 'row', justifyContent: 'center', gap: 4 },
  star: { padding: 6 },
});
