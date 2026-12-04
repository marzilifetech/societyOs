import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  ScrollView,
  View,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@marzi/ui-native';

import { api } from '../../src/lib/api';

// Soft card shadow matching the redesign-kit RoundCard surface.
const cardShadow = {
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 6 },
  shadowOpacity: 0.06,
  shadowRadius: 14,
  elevation: 2,
} as const;

type Bill = {
  id: string;
  month: string;
  amount: number;
  status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'OVERDUE';
  dueDate?: string;
  description?: string;
};

export default function MaintenanceScreen() {
  const [refreshing, setRefreshing] = useState(false);
  const {
    data: bills,
    isLoading,
    isError,
    refetch,
  } = useQuery<Bill[]>({
    queryKey: ['maintenance-bills'],
    queryFn: () => api.get<Bill[]>('/maintenance/bills'),
  });

  const pending = bills?.filter((b: any) => b.status === 'PENDING' || b.status === 'OVERDUE') ?? [];
  const totalDue = pending.reduce((sum: any, b: any) => sum + b.amount, 0);
  const hasOverdue = pending.some((b: any) => b.status === 'OVERDUE');
  const recentPaid = bills?.filter((b: any) => b.status === 'SUCCESS').slice(0, 3) ?? [];

  return (
    <SafeAreaView className="flex-1 bg-white">
      <View className="px-6 pt-4 pb-3 flex-row items-center gap-3">
        <TouchableOpacity
          onPress={() => router.back()}
          className="p-2"
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={24} color="#374151" />
        </TouchableOpacity>
        <View>
          <Text className="text-2xl font-bold text-gray-900">Maintenance</Text>
          <Text className="text-sm text-gray-500">Your society dues</Text>
        </View>
      </View>

      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color="#821A52" size="large" />
        </View>
      ) : isError ? (
        <View className="flex-1 items-center justify-center px-8">
          <Ionicons name="alert-circle" size={40} color="#DC2626" />
          <Text className="text-gray-900 text-lg font-semibold mb-4 mt-3">
            Failed to load bills
          </Text>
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
        <ScrollView
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                setRefreshing(true);
                await refetch();
                setRefreshing(false);
              }}
              tintColor="#821A52"
            />
          }
          contentContainerStyle={{ padding: 24, paddingBottom: 40 }}
        >
          {/* Overdue warning */}
          {hasOverdue && (
            <View className="bg-red-50 border border-red-200 rounded-2xl p-4 mb-4 flex-row items-center gap-3">
              <Ionicons name="alert-circle" size={28} color="#DC2626" />
              <View className="flex-1">
                <Text className="text-red-700 text-base font-semibold">Overdue Payment</Text>
                <Text className="text-red-600 text-sm mt-0.5">
                  Late fees may apply. Please pay at the society office as soon as possible.
                </Text>
              </View>
            </View>
          )}

          {/* Current dues card */}
          {pending.length > 0 && (
            <View
              className="bg-white border border-gray-100 rounded-2xl p-5 mb-6"
              style={cardShadow}
            >
              <View className="flex-row items-center gap-2 mb-1">
                <Ionicons name="cash" size={18} color="#821A52" />
                <Text className="text-gray-500 text-sm">Total Outstanding</Text>
              </View>
              <Text
                className={`text-4xl font-bold mb-1 ${hasOverdue ? 'text-red-600' : 'text-gray-900'}`}
              >
                ₹{totalDue.toLocaleString('en-IN')}
              </Text>
              {pending[0]?.dueDate && (
                <View className="flex-row items-center gap-1.5 mb-4">
                  <Ionicons name="time" size={14} color={hasOverdue ? '#DC2626' : '#6B7280'} />
                  <Text className={`text-base ${hasOverdue ? 'text-red-600' : 'text-gray-500'}`}>
                    Due:{' '}
                    {new Date(pending[0].dueDate).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'long',
                    })}
                  </Text>
                </View>
              )}
              {/* Payments are made at the society office — the app has no payment
                  gateway. This states it plainly instead of offering a Pay button. */}
              <View className="bg-gray-50 rounded-xl p-3 flex-row items-start gap-2">
                <Ionicons name="business-outline" size={18} color="#821A52" />
                <Text className="text-gray-600 text-sm flex-1 leading-5">
                  Please pay at the society office. Your bill is marked paid here once the office
                  records it.
                </Text>
              </View>
            </View>
          )}

          {/* Nothing outstanding. Without this the screen rendered only the
              header above a screenful of blank space, which reads as a
              failed load rather than good news — the most common state for a
              resident who pays on time. */}
          {pending.length === 0 && (
            <View
              className="bg-white border border-gray-100 rounded-2xl p-6 mb-6 items-center"
              style={cardShadow}
            >
              <View
                className="rounded-full items-center justify-center mb-3"
                style={{ width: 56, height: 56, backgroundColor: '#E7F4EC' }}
              >
                <Ionicons name="checkmark-circle" size={30} color="#1F7A45" />
              </View>
              <Text className="text-gray-900 text-lg font-semibold mb-1">No dues right now</Text>
              <Text className="text-gray-500 text-sm text-center leading-5">
                {recentPaid.length > 0
                  ? 'You are all paid up. New bills will show here as soon as they are raised.'
                  : 'When your society raises a maintenance bill, it will appear here.'}
              </Text>
            </View>
          )}

          {/* Recent payments */}
          {recentPaid.length > 0 && (
            <View className="mb-6">
              <View className="flex-row justify-between items-center mb-3">
                <Text className="text-gray-900 text-lg font-semibold">Recent Payments</Text>
                <TouchableOpacity
                  onPress={() => router.push('/maintenance/bills' as any)}
                  accessibilityRole="button"
                  accessibilityLabel="View all bills"
                >
                  <Text className="text-primary-500 text-sm font-semibold">View All</Text>
                </TouchableOpacity>
              </View>
              {recentPaid.map((bill: any) => (
                <TouchableOpacity
                  key={bill.id}
                  onPress={() => router.push(`/maintenance/bills/${bill.id}` as any)}
                  className="bg-white border border-gray-100 rounded-2xl p-4 mb-3 flex-row items-center"
                  style={cardShadow}
                  accessibilityRole="button"
                  accessibilityLabel={`View bill for ${new Date(`${bill.month}-01`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}`}
                >
                  <View className="w-10 h-10 rounded-xl bg-green-100 items-center justify-center mr-3">
                    <Ionicons name="receipt" size={20} color="#16A34A" />
                  </View>
                  <View className="flex-1">
                    <Text className="text-gray-900 text-base font-semibold">
                      {new Date(`${bill.month}-01`).toLocaleDateString('en-IN', {
                        month: 'long',
                        year: 'numeric',
                      })}
                    </Text>
                    <Text className="text-gray-500 text-sm mt-0.5">
                      {bill.description ?? 'Society Maintenance'}
                    </Text>
                  </View>
                  <View className="items-end gap-1">
                    <Text className="text-gray-900 text-base font-bold">
                      ₹{bill.amount.toLocaleString('en-IN')}
                    </Text>
                    <View className="bg-green-100 rounded-full px-2.5 py-0.5">
                      <Text className="text-green-700 text-xs font-semibold">Paid</Text>
                    </View>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}

          <TouchableOpacity
            onPress={() => router.push('/maintenance/bills' as any)}
            className="bg-white border border-gray-100 rounded-2xl py-4 items-center flex-row justify-center gap-2"
            style={cardShadow}
            accessibilityRole="button"
            accessibilityLabel="View all maintenance bills"
          >
            <Ionicons name="document-text" size={18} color="#821A52" />
            <Text className="text-primary-500 text-base font-semibold">View All Bills</Text>
          </TouchableOpacity>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
