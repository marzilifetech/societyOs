import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { useDesignSystem } from '@marzi/ui-native';

/**
 * The Indian food mark: a dot in a square for vegetarian, a triangle for
 * non-vegetarian — told apart by shape as well as colour. Decorative: the
 * words go in the row's text, which a screen reader reads.
 */
export function DietMark({ isVeg }: { isVeg: boolean }) {
  const ds = useDesignSystem();
  const tone = ds.tones[isVeg ? 'success' : 'danger'];
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.box, { borderColor: tone.ink }]}
    >
      <Ionicons name={isVeg ? 'ellipse' : 'triangle'} size={10} color={tone.ink} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    width: 20,
    height: 20,
    borderWidth: 2,
    borderRadius: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
