import { StyleSheet, View, Linking } from 'react-native';

import { Card, IconButton, Text } from '@marzi/ui-native';

import { flatLabel, type ServiceRequest } from '@societyos/api-client';

/**
 * Who asked, which flat, and what — at the top of every task screen. The
 * screens read `task.unit` / `task.requestedBy`, which the API never sends,
 * so they all said "Resident · Flat —".
 */
export function TaskSummaryCard({
  task,
  showCall = true,
}: {
  task: ServiceRequest;
  showCall?: boolean;
}) {
  const name = task.resident?.user?.name ?? 'Resident';
  const phone = task.resident?.user?.phone ?? null;
  const flat = flatLabel(task.resident?.flat);
  const floor = task.resident?.flat?.floor;

  return (
    <Card padding="lg" testID="task-summary">
      <View style={styles.gap}>
        <Text variant="overline" tone="muted">
          {task.category}
        </Text>
        <View style={styles.row}>
          <View style={styles.flex1}>
            <Text variant="bodyStrong">
              {name}
              {flat ? ` · Flat ${flat}` : ''}
            </Text>
            {typeof floor === 'number' ? (
              <Text variant="caption" tone="muted">
                Floor {floor}
              </Text>
            ) : null}
          </View>
          {showCall && phone ? (
            <IconButton
              tone="primary"
              icon="call"
              accessibilityLabel={`Call ${name}`}
              onPress={() => void Linking.openURL(`tel:${phone}`)}
            />
          ) : null}
        </View>
        {task.description ? <Text variant="body">{task.description}</Text> : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex1: { flex: 1 },
});
