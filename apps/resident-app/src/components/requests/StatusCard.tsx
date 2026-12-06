import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import type { StatusTone } from '@marzi/ui-core';
import { Card, StatusChip, Text, useDesignSystem } from '@marzi/ui-native';

export type StatusCardProps = {
  title: string;
  status: { label: string; tone: StatusTone };
  description?: string | null;
  /** One muted line under the description: a date, who is on it. */
  meta?: string;
  /** Said in full, in words: "Noise, Being reviewed. Opens the tracker." */
  accessibilityLabel: string;
  onPress: () => void;
};

/**
 * One request in a list (concierge, complaints): a single large target whose
 * state is a word as well as a colour, opening the request's tracker.
 */
export function StatusCard({
  title,
  status,
  description,
  meta,
  accessibilityLabel,
  onPress,
}: StatusCardProps) {
  const ds = useDesignSystem();
  return (
    <Card accessibilityLabel={accessibilityLabel} onPress={onPress}>
      <View style={styles.gap}>
        <View style={styles.between}>
          <Text variant="headline" style={styles.flex1}>
            {title}
          </Text>
          <StatusChip tone={status.tone}>{status.label}</StatusChip>
        </View>
        {description ? (
          <Text variant="body" tone="muted" numberOfLines={2}>
            {description}
          </Text>
        ) : null}
        <View style={styles.between}>
          <Text variant="caption" tone="muted" style={styles.flex1}>
            {meta ?? ''}
          </Text>
          <Ionicons name="chevron-forward" size={20} color={ds.colors['muted-foreground']} />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex1: { flex: 1 },
});
