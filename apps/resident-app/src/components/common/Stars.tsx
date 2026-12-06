import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { useDesignSystem } from '@marzi/ui-native';

/** "4 out of 5", "4.3 out of 5": a rating as a screen reader should say it. */
export const ratingWords = (rating: number) =>
  `${Number.isInteger(rating) ? rating : rating.toFixed(1)} out of 5`;

/**
 * Five stars, filled to the nearest whole star. Decorative: whatever shows
 * them carries the rating in words (`ratingWords`) as its label.
 */
export function Stars({ rating, size = 18 }: { rating: number; size?: number }) {
  const ds = useDesignSystem();
  const filled = Math.round(rating);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.row}
    >
      {[1, 2, 3, 4, 5].map((s) => (
        <Ionicons
          key={s}
          name={s <= filled ? 'star' : 'star-outline'}
          size={size}
          color={s <= filled ? ds.tones.warning.ink : ds.colors['muted-foreground']}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: 2 } });
