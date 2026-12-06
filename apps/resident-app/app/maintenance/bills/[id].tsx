import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import {
  ScrollView,
  View,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette, tones } from '@marzi/tokens/native';
import { plural } from '@marzi/ui-core';
import { Text } from '@marzi/ui-native';

import { api } from '../../../src/lib/api';
import { billBreakdownRows } from '../../../src/utils/bill';

type BillDetail = {
  id: string;
  month: string;
  amount: number;
  status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'OVERDUE' | 'WAIVED' | 'REFUNDED';
  dueDate?: string;
  description?: string;
  breakdown?: Record<string, unknown>;
  payments?: { id: string; amount: number; paidAt: string }[];
  penaltyAmount?: number;
};

const STATUS_BADGE: Record<string, { bg: string; text: string; label: string }> = {
  PENDING: { bg: 'bg-tone-progress', text: 'text-tone-progress-ink', label: 'Pending' },
  SUCCESS: { bg: 'bg-tone-success', text: 'text-tone-success-ink', label: 'Paid' },
  FAILED: { bg: 'bg-tone-danger', text: 'text-tone-danger-ink', label: 'Failed' },
  OVERDUE: { bg: 'bg-tone-danger', text: 'text-tone-danger-ink', label: 'Overdue' },
  WAIVED: { bg: 'bg-muted', text: 'text-foreground', label: 'Waived' },
  REFUNDED: { bg: 'bg-muted', text: 'text-foreground', label: 'Refunded' },
};

export default function BillDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  const {
    data: bill,
    isLoading,
    isError,
    refetch,
  } = useQuery<BillDetail>({
    queryKey: ['bill', id],
    queryFn: () => api.get<BillDetail>(`/maintenance/bills/${id}`),
    enabled: !!id,
  });

  const downloadReceipt = async () => {
    const paymentId = bill?.payments?.[0]?.id;
    if (!paymentId) {
      Alert.alert('Receipt unavailable', 'No completed payment found for this bill.');
      return;
    }
    try {
      const r = await api.get<{ url: string }>(`/maintenance/receipt/${paymentId}`);
      if (r?.url) await Linking.openURL(r.url);
    } catch (e: any) {
      Alert.alert('Download failed', e?.message ?? 'Unable to download receipt.');
    }
  };

  const isPending = bill?.status === 'PENDING' || bill?.status === 'OVERDUE';
  const isOverdue = bill?.status === 'OVERDUE';
  const breakdownRows = billBreakdownRows(bill?.breakdown);
  const daysOverdue = bill?.dueDate
    ? Math.max(0, Math.floor((Date.now() - new Date(bill.dueDate).getTime()) / 86400000))
    : 0;

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="px-6 pt-4 pb-3 flex-row items-center gap-3">
        <TouchableOpacity
          onPress={() => router.back()}
          className="p-2"
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={24} color={palette.foreground} />
        </TouchableOpacity>
        <Text className="text-foreground text-xl font-bold">Bill Details</Text>
      </View>

      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={palette['primary-ink']} size="large" />
        </View>
      ) : isError ? (
        <View className="flex-1 items-center justify-center px-8">
          <Ionicons name="alert-circle" size={40} color={tones.danger.ink} />
          <Text className="text-foreground text-lg font-semibold mb-4 mt-3">Failed to load</Text>
          <TouchableOpacity
            onPress={() => refetch()}
            className="bg-primary-500 rounded-xl px-6 py-3"
          >
            <Text className="text-white font-semibold">Retry</Text>
          </TouchableOpacity>
        </View>
      ) : bill ? (
        <>
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ padding: 24, paddingBottom: 40 }}
          >
            {isOverdue && daysOverdue > 0 && (
              <View className="bg-tone-danger border border-tone-danger-border rounded-2xl p-4 mb-4 flex-row items-center gap-3">
                <Ionicons name="alert-circle" size={28} color={tones.danger.ink} />
                <View className="flex-1">
                  <Text className="text-tone-danger-ink font-semibold">
                    {plural(daysOverdue, 'day')} overdue
                  </Text>
                  {bill.penaltyAmount ? (
                    <Text className="text-tone-danger-ink text-xs mt-1">
                      Late fee: ₹{bill.penaltyAmount.toLocaleString('en-IN')}
                    </Text>
                  ) : null}
                </View>
              </View>
            )}

            <View className="bg-background border border-border rounded-2xl p-5 mb-4">
              <Row
                label="Period"
                value={new Date(`${bill.month}-01`).toLocaleDateString('en-IN', {
                  month: 'long',
                  year: 'numeric',
                })}
              />
              {bill.dueDate && (
                <Row
                  label="Due Date"
                  value={new Date(bill.dueDate).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                  highlight={isOverdue}
                />
              )}
              <View className="flex-row justify-between mb-3 items-center">
                <Text className="text-muted-foreground text-sm">Status</Text>
                <View
                  className={`rounded-full px-2.5 py-1 ${STATUS_BADGE[bill.status]?.bg ?? 'bg-muted'}`}
                >
                  <Text
                    className={`text-xs font-semibold ${STATUS_BADGE[bill.status]?.text ?? 'text-foreground'}`}
                  >
                    {STATUS_BADGE[bill.status]?.label ?? bill.status}
                  </Text>
                </View>
              </View>
              <View className="border-t border-border mt-3 pt-3 flex-row justify-between items-center">
                <Text className="text-foreground font-bold text-lg">Total</Text>
                <Text
                  className={`font-bold text-2xl ${isOverdue ? 'text-tone-danger-ink' : 'text-primary-500'}`}
                >
                  ₹{bill.amount.toLocaleString('en-IN')}
                </Text>
              </View>
            </View>

            {breakdownRows.length > 0 && (
              <View className="bg-background border border-border rounded-2xl p-5 mb-4">
                <View className="flex-row items-center gap-2 mb-3">
                  <Ionicons name="document-text" size={16} color={palette.foreground} />
                  <Text className="text-foreground font-semibold">Breakdown</Text>
                </View>
                {breakdownRows.map((row) => (
                  <View key={row.key} className="flex-row justify-between mb-2">
                    <Text className="text-muted-foreground text-sm">{row.label}</Text>
                    <Text className="text-foreground text-sm">{row.value}</Text>
                  </View>
                ))}
              </View>
            )}

            {bill.payments?.length ? (
              <View className="bg-background border border-border rounded-2xl p-5 mb-4">
                <View className="flex-row items-center gap-2 mb-3">
                  <Ionicons name="receipt" size={16} color={palette.foreground} />
                  <Text className="text-foreground font-semibold">Payment History</Text>
                </View>
                {bill.payments.map((p: any) => (
                  <View key={p.id} className="flex-row justify-between items-center mb-2">
                    <View className="flex-row items-center gap-2">
                      <Ionicons name="checkmark-circle" size={14} color={tones.success.ink} />
                      <Text className="text-muted-foreground text-sm">
                        {new Date(p.paidAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                        })}
                      </Text>
                    </View>
                    <Text className="text-tone-success-ink text-sm font-semibold">
                      ₹{p.amount.toLocaleString('en-IN')}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </ScrollView>

          {isPending ? (
            // Bills are paid at the society office; the app has no payment gateway.
            <View className="px-6 pb-6">
              <View className="bg-background border border-border rounded-2xl p-4 flex-row items-start gap-2">
                <Ionicons name="business-outline" size={18} color={palette['primary-ink']} />
                <Text className="text-muted-foreground text-sm flex-1 leading-5">
                  Please pay ₹{bill.amount.toLocaleString('en-IN')} at the society office. This bill
                  is marked paid here once the office records it.
                </Text>
              </View>
            </View>
          ) : bill.status === 'SUCCESS' ? (
            <View className="px-6 pb-6">
              <TouchableOpacity
                onPress={downloadReceipt}
                accessibilityLabel="Download receipt"
                accessibilityRole="button"
                className="bg-background border border-border rounded-2xl py-4 items-center flex-row justify-center gap-2"
              >
                <Ionicons name="receipt" size={18} color={tones.success.ink} />
                <Text className="text-tone-success-ink font-bold text-base">Download Receipt</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </>
      ) : null}
    </SafeAreaView>
  );
}

function Row({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <View className="flex-row justify-between mb-3">
      <Text className="text-muted-foreground text-sm">{label}</Text>
      <Text
        className={`text-sm ${highlight ? 'text-tone-danger-ink font-semibold' : 'text-foreground'}`}
      >
        {value}
      </Text>
    </View>
  );
}
