import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  FlatList,
  View,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Alert,
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette, tones } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { api, getText } from '../../../src/lib/api';

type Bill = {
  id: string;
  month: string;
  amount: number;
  status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'OVERDUE' | 'WAIVED' | 'REFUNDED';
  dueDate?: string;
  description?: string;
};

const STATUS_META: Record<string, { label: string; bg: string; text: string }> = {
  PENDING: { label: 'Pending', bg: 'bg-tone-progress', text: 'text-tone-progress-ink' },
  SUCCESS: { label: 'Paid', bg: 'bg-tone-success', text: 'text-tone-success-ink' },
  FAILED: { label: 'Failed', bg: 'bg-tone-danger', text: 'text-tone-danger-ink' },
  OVERDUE: { label: 'Overdue', bg: 'bg-tone-danger', text: 'text-tone-danger-ink' },
  WAIVED: { label: 'Waived', bg: 'bg-muted', text: 'text-foreground' },
  REFUNDED: { label: 'Refunded', bg: 'bg-muted', text: 'text-foreground' },
};
// Unknown statuses show as-is, never as "Pending".
const UNKNOWN_META = { bg: 'bg-muted', text: 'text-foreground' };

export default function BillsListScreen() {
  const [refreshing, setRefreshing] = useState(false);

  // The export is fetched in-app with the bearer token and handed to the share
  // sheet. It used to open the URL in the browser, which carries no token (401),
  // and read the API base via globalThis.process.env, which is not inlined in
  // release builds, so it pointed at localhost on every real device.
  const handleExport = async () => {
    try {
      const csv = await getText('/maintenance/bills/export?format=csv');
      await Share.share({ title: 'Maintenance bills', message: csv });
    } catch {
      Alert.alert('Export failed', 'Could not export your bills. Please try again.');
    }
  };

  const {
    data: bills,
    isLoading,
    isError,
    refetch,
  } = useQuery<Bill[]>({
    queryKey: ['maintenance-bills'],
    queryFn: () => api.get<Bill[]>('/maintenance/bills'),
  });

  const sorted = [...(bills ?? [])].sort((a, b) => b.month.localeCompare(a.month));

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
        <Text className="text-foreground text-2xl font-bold flex-1">All Bills</Text>
        <TouchableOpacity
          onPress={handleExport}
          className="bg-primary-50 rounded-lg px-3 py-2 flex-row items-center gap-1.5"
          accessibilityRole="button"
          accessibilityLabel="Export bills as CSV"
        >
          <Ionicons name="document-text" size={14} color={palette['primary-ink']} />
          <Text className="text-primary-500 text-sm font-semibold">Export CSV</Text>
        </TouchableOpacity>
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
            accessibilityRole="button"
            accessibilityLabel="Retry loading bills"
          >
            <Text className="text-white font-semibold">Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={sorted}
          keyExtractor={(b) => b.id}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={7}
          contentContainerStyle={{ padding: 24, paddingBottom: 40 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                await refetch();
                setRefreshing(false);
              }}
              tintColor={palette['primary-ink']}
            />
          }
          ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
          ListEmptyComponent={
            <View className="items-center py-20">
              <View className="w-20 h-20 rounded-full bg-primary-50 items-center justify-center mb-4">
                <Ionicons name="receipt-outline" size={36} color={palette['primary-ink']} />
              </View>
              <Text className="text-foreground text-lg font-semibold mb-2">No bills yet</Text>
              <Text className="text-muted-foreground text-sm">Your bills will appear here</Text>
            </View>
          }
          renderItem={({ item: bill }) => {
            const meta = STATUS_META[bill.status] ?? {
              ...UNKNOWN_META,
              label: String(bill.status ?? ''),
            };
            const isOverdue = bill.status === 'OVERDUE';
            const isPaid = bill.status === 'SUCCESS';
            return (
              <TouchableOpacity
                onPress={() => router.push(`/maintenance/bills/${bill.id}` as any)}
                className="bg-background border border-border rounded-2xl p-4 flex-row items-center"
                accessibilityRole="button"
                accessibilityLabel={`View bill for ${new Date(`${bill.month}-01`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}, amount ₹${bill.amount.toLocaleString('en-IN')}, status ${meta.label}`}
              >
                <View
                  className={`w-10 h-10 rounded-xl items-center justify-center mr-3 ${isPaid ? 'bg-tone-success' : isOverdue ? 'bg-tone-danger' : 'bg-tone-progress'}`}
                >
                  <Ionicons
                    name={isPaid ? 'checkmark-circle' : isOverdue ? 'alert-circle' : 'receipt'}
                    size={20}
                    color={
                      isPaid ? tones.success.ink : isOverdue ? tones.danger.ink : tones.progress.ink
                    }
                  />
                </View>
                <View className="flex-1">
                  <Text className="text-foreground text-base font-semibold">
                    {new Date(`${bill.month}-01`).toLocaleDateString('en-IN', {
                      month: 'long',
                      year: 'numeric',
                    })}
                  </Text>
                  <Text className="text-muted-foreground text-sm mt-0.5">
                    {bill.description ?? 'Society Maintenance'}
                  </Text>
                  {bill.dueDate && (
                    <View className="flex-row items-center gap-1 mt-0.5">
                      <Ionicons name="time" size={12} color={palette['muted-foreground']} />
                      <Text className="text-muted-foreground text-xs">
                        Due:{' '}
                        {new Date(bill.dueDate).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                        })}
                      </Text>
                    </View>
                  )}
                </View>
                <View className="items-end gap-2">
                  <Text
                    className={`text-lg font-bold ${isOverdue ? 'text-tone-danger-ink' : 'text-foreground'}`}
                  >
                    ₹{bill.amount.toLocaleString('en-IN')}
                  </Text>
                  <View className={`rounded-full px-3 py-0.5 ${meta.bg}`}>
                    <Text className={`text-xs font-semibold ${meta.text}`}>{meta.label}</Text>
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}
