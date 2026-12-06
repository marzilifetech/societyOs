import { StyleSheet, View } from 'react-native';

import { Button, Card, Text } from '@marzi/ui-native';

import { StarStrip } from './StarStrip';

export type Review = {
  id: string;
  stars?: number;
  rating?: number;
  comment?: string | null;
  createdAt?: string;
  reviewer?: { name?: string; flat?: string | null };
  anonymous?: boolean;
};

export const reviewerName = (r: Review) =>
  r.anonymous ? 'Anonymous' : (r.reviewer?.name ?? 'A resident');

/**
 * One review. Reporting it was a long press, which a screen reader cannot
 * discover and most people never try; it is a visible button now.
 */
export function ReviewCard({ review, onReport }: { review: Review; onReport: () => void }) {
  const stars = review.stars ?? review.rating ?? 0;
  const date = review.createdAt
    ? new Date(review.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
    : null;
  const name = reviewerName(review);
  const who =
    !review.anonymous && review.reviewer?.flat ? `${name} · Flat ${review.reviewer.flat}` : name;
  return (
    <Card testID={`review-${review.id}`}>
      <View style={styles.row}>
        <StarStrip value={stars} />
        {date ? (
          <Text variant="caption" tone="muted">
            {date}
          </Text>
        ) : null}
      </View>
      {review.comment ? (
        <Text variant="body" style={styles.comment}>
          {review.comment}
        </Text>
      ) : null}
      <View style={styles.row}>
        <Text variant="caption" tone="muted" style={styles.flex1}>
          {who}
        </Text>
        <Button
          tone="ghost"
          size="sm"
          icon="flag-outline"
          accessibilityLabel={`Report the review from ${name}`}
          onPress={onReport}
        >
          Report
        </Button>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  flex1: { flex: 1 },
  comment: { marginVertical: 8 },
});
