import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { formatINR } from '@marzi/ui-core';
import { Card, StatusChip, Text, useDesignSystem } from '@marzi/ui-native';

import { billDate, billMonth, billStatus, type ResidentBill } from '../../utils/maintenance';

/**
 * One maintenance bill in a list: the month, the amount and its status in
 * words, one large target that opens the bill. Announced in full
 * ("November 2026, ₹2,500, Paid. Opens the bill.").
 */
export function BillCard({ bill, showDue = true }: { bill: ResidentBill; showDue?: boolean }) {
  const ds = useDesignSystem();
  const month = billMonth(bill.month);
  const status = billStatus(bill.status);
  const amount = formatINR(bill.amount);
  const due = showDue && bill.dueDate ? billDate(bill.dueDate) : '';
  return (
    <Card
      accessibilityLabel={`${month}, ${amount}, ${status.label}. Opens the bill.`}
      onPress={() => router.push(`/maintenance/bills/${bill.id}`)}
    >
      <View style={styles.gap}>
        <View style={styles.between}>
          <Text variant="headline" style={styles.flex1}>
            {month}
          </Text>
          <StatusChip tone={status.tone}>{status.label}</StatusChip>
        </View>
        <View style={styles.between}>
          <View style={styles.flex1}>
            <Text variant="body" tone="muted" numberOfLines={1}>
              {bill.description ?? 'Society maintenance'}
            </Text>
            {due ? (
              <Text variant="caption" tone="muted">
                Due {due}
              </Text>
            ) : null}
          </View>
          <Text variant="title3" tone={bill.status === 'OVERDUE' ? 'destructive' : 'default'}>
            {amount}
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
