import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { Tappable, Text, useDesignSystem } from '@marzi/ui-native';

type IconName = keyof typeof Ionicons.glyphMap;

/** `tel:` wants digits and a leading +, nothing else. */
export const telUrl = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;

/**
 * One number to call: who, the number itself, and the word "Call" — a
 * screen reader hears "Call Security desk, 080 4000 1234", not just a name.
 */
export function CallRow({
  name,
  phone,
  icon,
  onCall,
}: {
  name: string;
  phone: string;
  icon: IconName;
  onCall: () => void;
}) {
  const ds = useDesignSystem();
  return (
    <Tappable
      onPress={onCall}
      accessibilityRole="button"
      accessibilityLabel={`Call ${name}, ${phone}`}
      style={[
        styles.row,
        {
          minHeight: ds.sizes.listRowMinHeight,
          gap: ds.sizes.cardPadding,
          paddingHorizontal: ds.sizes.cardPadding,
        },
      ]}
      pressedStyle={{ backgroundColor: ds.colors.muted }}
    >
      <View style={[styles.icon, { backgroundColor: ds.colors['band-subtle'] }]}>
        <Ionicons name={icon} size={ds.sizes.iconMd} color={ds.colors['primary-ink']} />
      </View>
      <View style={styles.text}>
        <Text variant="bodyStrong" numberOfLines={2}>
          {name}
        </Text>
        <Text variant="caption" tone="muted">
          {phone}
        </Text>
      </View>
      <View style={styles.call}>
        <Ionicons name="call" size={ds.sizes.iconSm} color={ds.colors['primary-ink']} />
        <Text variant="bodyStrong" style={{ color: ds.colors['primary-ink'] }}>
          Call
        </Text>
      </View>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  icon: {
    width: 44,
    height: 44,
    borderRadius: radiusRoles.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2 },
  call: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
