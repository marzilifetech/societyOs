import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { useDesignSystem } from '@marzi/ui-native';

type Props = { value: number; size?: number };

/**
 * Five stars, read out as "4 out of 5 stars". The glyphs are a picture of
 * the number, so colour is never the only way to tell a 2 from a 4.
 */
export function StarStrip({ value, size = 16 }: Props) {
  const ds = useDesignSystem();
  const full = Math.max(0, Math.min(5, Math.round(value)));
  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${full} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((i) => (
        <Ionicons
          key={i}
          name={i <= full ? 'star' : 'star-outline'}
          size={size}
          color={i <= full ? ds.tones.progress.ink : ds.colors['border-strong']}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: 1 } });
