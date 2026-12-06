import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { Text, useDesignSystem } from '@marzi/ui-native';

import { birthdayLabel } from '../../lib/birthdays';
import { initials, type Birthday } from '../../lib/notice-board';

/**
 * A neighbour's birthday: initials, name, the day and their flat. Read as
 * one line — "Asha Rao, Today, flat A-101" — not as initials then a name.
 */
export function BirthdayRow({ birthday: b, first }: { birthday: Birthday; first: boolean }) {
  const ds = useDesignSystem();
  const when = birthdayLabel(b.date);
  const divider = first ? 0 : StyleSheet.hairlineWidth;
  return (
    <View
      accessible
      accessibilityLabel={`${b.name}, ${when}, flat ${b.flat}`}
      style={[
        styles.row,
        {
          minHeight: ds.sizes.listRowMinHeight,
          paddingHorizontal: ds.sizes.cardPadding,
          borderTopWidth: divider,
          borderTopColor: ds.colors.border,
        },
      ]}
    >
      <View
        style={[
          styles.avatar,
          {
            width: ds.sizes.touchTarget,
            height: ds.sizes.touchTarget,
            backgroundColor: ds.colors.band,
          },
        ]}
      >
        <Text variant="label" style={{ color: ds.colors['primary-ink'] }}>
          {initials(b.name)}
        </Text>
      </View>
      <View style={styles.text}>
        <Text variant="bodyStrong">{b.name}</Text>
        <Text variant="caption" tone="muted">
          {`${when} · Flat ${b.flat}`}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  avatar: { borderRadius: radiusRoles.pill, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
});
