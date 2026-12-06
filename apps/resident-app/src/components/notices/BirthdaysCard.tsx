import { StyleSheet, View } from 'react-native';

import { Card, Text, TextLink, useDesignSystem } from '@marzi/ui-native';

import { birthdayLabel } from '../../lib/birthdays';
import { initials, type Birthday } from '../../lib/notice-board';

type Props = {
  birthdays: Birthday[];
  /** Today's, or else the coming fortnight's. */
  today: boolean;
  onSeeAll: () => void;
};

/** Neighbours' birthdays: today's if there are any, else the next few. */
export function BirthdaysCard({ birthdays, today, onSeeAll }: Props) {
  const ds = useDesignSystem();
  return (
    <View style={{ gap: ds.sizes.sectionGap }}>
      <View style={styles.heading}>
        <Text variant="title3" accessibilityRole="header">
          {today ? 'Birthdays today' : 'Upcoming birthdays'}
        </Text>
        <TextLink onPress={onSeeAll} chevron>
          See all
        </TextLink>
      </View>
      <Card padding="none">
        {birthdays.map((b, i) => {
          const divider = i > 0 ? StyleSheet.hairlineWidth : 0;
          return (
            <View
              key={b.id}
              accessible
              accessibilityLabel={`${b.name}, ${birthdayLabel(b.date)}, flat ${b.flat}`}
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
                  {`${birthdayLabel(b.date)} · Flat ${b.flat}`}
                </Text>
              </View>
            </View>
          );
        })}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  avatar: { borderRadius: 9999, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 2 },
});
