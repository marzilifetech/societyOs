import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { formatINR, plural } from '@marzi/ui-core';
import {
  Banner,
  Button,
  Card,
  ErrorState,
  Screen,
  ScreenHeader,
  Skeleton,
  StatusChip,
  Text,
  useToast,
} from '@marzi/ui-native';

import { DetailRow } from '../../../src/components/requests/DetailRow';
import { api } from '../../../src/lib/api';
import { billBreakdownRows } from '../../../src/utils/bill';
import {
  billDate,
  billMonth,
  billStatus,
  daysOverdue,
  isBillDue,
  receiptPayment,
  type ResidentBill,
} from '../../../src/utils/maintenance';

type BillDetail = ResidentBill & {
  breakdown?: Record<string, unknown>;
  payments?: { id: string; amount: number; paidAt?: string | null; status?: string }[];
  penaltyAmount?: number;
};

const back = () => (router.canGoBack() ? router.back() : router.replace('/maintenance/bills'));

/**
 * One maintenance bill: the period, the amount, how it is made up, and the
 * payments recorded against it. Unpaid bills say where to pay (the society
 * office; the app has no gateway); paid ones open their receipt.
 */
export default function BillDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const [opening, setOpening] = useState(false);

  const query = useQuery<BillDetail>({
    queryKey: ['bill', id],
    queryFn: () => api.get<BillDetail>(`/maintenance/bills/${id}`),
    enabled: !!id,
  });

  const header = <ScreenHeader variant="compact" title="Bill" onBack={back} />;

  if (query.isPending) {
    return (
      <Screen header={header}>
        <Skeleton height={176} radius={radiusRoles.card} />
        <Skeleton height={120} radius={radiusRoles.card} />
      </Screen>
    );
  }
  const bill = query.data;
  if (!bill) {
    return (
      <Screen header={header}>
        <ErrorState onRetry={() => void query.refetch()} />
      </Screen>
    );
  }

  const downloadReceipt = async () => {
    const paymentId = receiptPayment(bill.payments)?.id;
    if (!paymentId) {
      toast.show({ tone: 'danger', message: 'No completed payment found for this bill.' });
      return;
    }
    setOpening(true);
    try {
      const r = await api.get<{ url: string }>(`/maintenance/receipt/${paymentId}`);
      if (r?.url) await Linking.openURL(r.url);
    } catch (e) {
      toast.show({
        tone: 'danger',
        message: (e instanceof Error && e.message) || 'Unable to download the receipt.',
      });
    } finally {
      setOpening(false);
    }
  };

  const status = billStatus(bill.status);
  const overdue = bill.status === 'OVERDUE';
  const lateDays = overdue ? daysOverdue(bill.dueDate) : 0;
  const breakdownRows = billBreakdownRows(bill.breakdown);
  const amount = formatINR(bill.amount);

  const footer =
    bill.status === 'SUCCESS' ? (
      <Button
        tone="outline"
        size="lg"
        fullWidth
        icon="receipt-outline"
        loading={opening}
        onPress={() => void downloadReceipt()}
      >
        Download receipt
      </Button>
    ) : undefined;

  return (
    <Screen
      header={header}
      footer={footer}
      onRefresh={() => void query.refetch()}
      refreshing={query.isRefetching}
    >
      {lateDays > 0 ? (
        <Banner
          tone="danger"
          title={`${plural(lateDays, 'day')} overdue`}
          body={bill.penaltyAmount ? `Late fee: ${formatINR(bill.penaltyAmount)}` : undefined}
        />
      ) : null}

      <Card>
        <View style={styles.gap}>
          <View style={styles.between}>
            <Text variant="headline" style={styles.flex1}>
              {billMonth(bill.month)}
            </Text>
            <StatusChip tone={status.tone}>{status.label}</StatusChip>
          </View>
          <Text variant="display" tone={overdue ? 'destructive' : 'default'}>
            {amount}
          </Text>
          {bill.description ? (
            <Text variant="body" tone="muted">
              {bill.description}
            </Text>
          ) : null}
          {bill.dueDate ? (
            <DetailRow label="Due date" value={billDate(bill.dueDate, true)} />
          ) : null}
        </View>
      </Card>

      {breakdownRows.length > 0 ? (
        <Card>
          <View style={styles.gap}>
            <Text variant="headline">Breakdown</Text>
            {breakdownRows.map((row) => (
              <DetailRow key={row.key} label={row.label} value={row.value} />
            ))}
          </View>
        </Card>
      ) : null}

      {bill.payments?.length ? (
        <Card>
          <View style={styles.gap}>
            <Text variant="headline">Payments</Text>
            {bill.payments.map((p) => (
              <DetailRow
                key={p.id}
                label={(p.paidAt && billDate(p.paidAt, true)) || '—'}
                value={
                  p.status && p.status !== 'SUCCESS'
                    ? `${formatINR(p.amount)} · ${billStatus(p.status).label}`
                    : formatINR(p.amount)
                }
              />
            ))}
          </View>
        </Card>
      ) : null}

      {isBillDue(bill.status) ? (
        <Banner
          tone="info"
          title={`Please pay ${amount} at the society office.`}
          body="This bill is marked paid here once the office records it."
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
  between: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex1: { flex: 1 },
});
