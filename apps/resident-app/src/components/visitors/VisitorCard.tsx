import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { Card, StatusChip, Text, useDesignSystem } from '@marzi/ui-native';

import { addedLine, canDecideVisitor, visitorChip, type VisitorLike } from '../../utils/visitor';

export type VisitorRow = VisitorLike & {
  id: string;
  name?: string | null;
  purpose?: string | null;
  createdAt?: string | null;
  validUntil?: string | null;
};

/** One visitor: who, why, when they were added, and where the pass stands. */
export function VisitorCard({ visitor, onPress }: { visitor: VisitorRow; onPress: () => void }) {
  const ds = useDesignSystem();
  const chip = visitorChip(visitor);
  const waiting = canDecideVisitor(visitor);
  const added = addedLine(visitor.createdAt);
  const name = visitor.name?.trim() || 'Visitor';

  return (
    <Card
      padding="lg"
      variant={waiting ? 'tinted' : 'elevated'}
      tint={waiting ? 'progress' : undefined}
      onPress={onPress}
      accessibilityLabel={[
        name,
        chip.label,
        visitor.purpose,
        waiting ? 'Opens your decision' : 'Opens the pass',
      ]
        .filter(Boolean)
        .join(', ')}
    >
      <View style={styles.row}>
        <View
          style={[
            styles.icon,
            {
              width: ds.sizes.touchTarget,
              height: ds.sizes.touchTarget,
              backgroundColor: waiting ? ds.colors.card : ds.colors.band,
            },
          ]}
        >
          <Ionicons
            name={waiting ? 'notifications-outline' : 'person-outline'}
            size={ds.sizes.iconMd}
            color={waiting ? ds.tones.progress.ink : ds.colors['primary-ink']}
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
        </View>
        <View style={styles.text}>
          <Text variant="headline">{name}</Text>
          {visitor.purpose ? (
            <Text variant="body" tone="muted" numberOfLines={2}>
              {visitor.purpose}
            </Text>
          ) : null}
          {added ? (
            <Text variant="caption" tone="muted">
              {added}
            </Text>
          ) : null}
          <View style={styles.chip}>
            <StatusChip tone={chip.tone}>{chip.label}</StatusChip>
          </View>
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  icon: { borderRadius: 9999, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, gap: 6 },
  chip: { flexDirection: 'row', marginTop: 2 },
});
