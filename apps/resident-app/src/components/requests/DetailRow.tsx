import { StyleSheet, View } from 'react-native';

import { Divider, Text } from '@marzi/ui-native';

/** A label and its value on one line, under a divider, in a details card. */
export function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <>
      <Divider />
      <View style={styles.detail}>
        <Text variant="body" tone="muted">
          {label}
        </Text>
        <Text variant="bodyStrong" style={styles.value}>
          {value}
        </Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  detail: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  value: { flexShrink: 1, textAlign: 'right' },
});
