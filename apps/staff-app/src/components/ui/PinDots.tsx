import { View } from 'react-native';

import { useDesignSystem } from '@marzi/ui-native';

const DOT = 18;

/**
 * Four filled/empty dots showing PIN progress.
 *
 * Replaces a `secureTextEntry` TextInput that rendered "••••" as its
 * PLACEHOLDER: because the placeholder looked identical to a filled PIN, the
 * field appeared to already contain four digits before the user typed
 * anything, and there was no feedback at all as they typed. Drawing the dots
 * ourselves makes progress unambiguous.
 */
export function PinDots({
  length,
  filled,
  error,
}: {
  length: number;
  filled: number;
  error?: boolean;
}) {
  const ds = useDesignSystem();
  // Drawn on the maroon band: filled in the band's foreground, open ones
  // outlined in its cream, all of them in the danger tone after a wrong PIN.
  const fill = error ? ds.tones.danger.border : ds.colors['primary-foreground'];
  const open = error ? ds.tones.danger.border : ds.colors['primary-band-foreground'];
  return (
    <View
      style={{ flexDirection: 'row', justifyContent: 'center', gap: DOT }}
      accessibilityLabel={`${filled} of ${length} digits entered`}
    >
      {Array.from({ length }).map((_, i) => {
        const on = i < filled;
        return (
          <View
            key={`dot-${i}`}
            style={{
              width: DOT,
              height: DOT,
              borderRadius: DOT / 2,
              borderWidth: 2,
              borderColor: on ? fill : open,
              backgroundColor: on ? fill : undefined,
            }}
          />
        );
      })}
    </View>
  );
}
