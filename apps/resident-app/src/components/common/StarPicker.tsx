import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { Tappable, Text, useDesignSystem } from '@marzi/ui-native';

const STAR_WORDS = ['Poor', 'Fair', 'Good', 'Very good', 'Excellent'] as const;

/** Five stars as a radio group: each says its number and meaning, and whether it is chosen. */
export function StarPicker({ value, onChange }: { value: number; onChange: (n: number) => void }) {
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
export function RatingHint({ rating, showErrors }: { rating: number; showErrors: boolean }) {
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

const styles = StyleSheet.create({
  stars: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap' },
  star: { alignItems: 'center', justifyContent: 'center' },
});
