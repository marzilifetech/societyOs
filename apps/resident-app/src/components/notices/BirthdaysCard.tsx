import { StyleSheet, View } from 'react-native';

import { Card, Text, TextLink, useDesignSystem } from '@marzi/ui-native';

import { BirthdayRow } from './BirthdayRow';
import type { Birthday } from '../../lib/notice-board';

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
        {birthdays.map((b, i) => (
          <BirthdayRow key={b.id} birthday={b} first={i === 0} />
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
