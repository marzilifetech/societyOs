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

import { palette, tones } from '@marzi/tokens/native';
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
        <View>
          <Text className="text-2xl font-bold text-foreground">Maintenance</Text>
          <Text className="text-sm text-muted-foreground">Your society dues</Text>
        </View>
      </View>

      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={palette['primary-ink']} size="large" />
        </View>
      ) : isError ? (
        <View className="flex-1 items-center justify-center px-8">
          <Ionicons name="alert-circle" size={40} color={tones.danger.ink} />
          <Text className="text-foreground text-lg font-semibold mb-4 mt-3">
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
              tintColor={palette['primary-ink']}
            />
          }
          contentContainerStyle={{ padding: 24, paddingBottom: 40 }}
        >
          {/* Overdue warning */}
          {hasOverdue && (
            <View className="bg-tone-danger border border-tone-danger-border rounded-2xl p-4 mb-4 flex-row items-center gap-3">
              <Ionicons name="alert-circle" size={28} color={tones.danger.ink} />
              <View className="flex-1">
                <Text className="text-tone-danger-ink text-base font-semibold">
                  Overdue Payment
                </Text>
                <Text className="text-tone-danger-ink text-sm mt-0.5">
                  Late fees may apply. Please pay at the society office as soon as possible.
                </Text>
              </View>
            </View>
          )}

          {/* Current dues card */}
          {pending.length > 0 && (
            <View
              className="bg-card border border-card-border rounded-2xl p-5 mb-6"
              style={cardShadow}
            >
              <View className="flex-row items-center gap-2 mb-1">
                <Ionicons name="cash" size={18} color={palette['primary-ink']} />
                <Text className="text-muted-foreground text-sm">Total Outstanding</Text>
              </View>
              <Text
                className={`text-4xl font-bold mb-1 ${hasOverdue ? 'text-tone-danger-ink' : 'text-foreground'}`}
              >
                ₹{totalDue.toLocaleString('en-IN')}
              </Text>
              {pending[0]?.dueDate && (
                <View className="flex-row items-center gap-1.5 mb-4">
                  <Ionicons
                    name="time"
                    size={14}
                    color={hasOverdue ? tones.danger.ink : palette['muted-foreground']}
                  />
                  <Text
                    className={`text-base ${hasOverdue ? 'text-tone-danger-ink' : 'text-muted-foreground'}`}
                  >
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
              <View className="bg-background rounded-xl p-3 flex-row items-start gap-2">
                <Ionicons name="business-outline" size={18} color={palette['primary-ink']} />
                <Text className="text-muted-foreground text-sm flex-1 leading-5">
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
              className="bg-card border border-card-border rounded-2xl p-6 mb-6 items-center"
              style={cardShadow}
            >
              <View
                className="rounded-full items-center justify-center mb-3"
                style={{ width: 56, height: 56, backgroundColor: tones.success.surface }}
              >
                <Ionicons name="checkmark-circle" size={30} color={tones.success.ink} />
              </View>
              <Text className="text-foreground text-lg font-semibold mb-1">No dues right now</Text>
              <Text className="text-muted-foreground text-sm text-center leading-5">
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
                <Text className="text-foreground text-lg font-semibold">Recent Payments</Text>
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
                  className="bg-card border border-card-border rounded-2xl p-4 mb-3 flex-row items-center"
                  style={cardShadow}
                  accessibilityRole="button"
                  accessibilityLabel={`View bill for ${new Date(`${bill.month}-01`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}`}
                >
                  <View className="w-10 h-10 rounded-xl bg-tone-success items-center justify-center mr-3">
                    <Ionicons name="receipt" size={20} color={tones.success.ink} />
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
                  </View>
                  <View className="items-end gap-1">
                    <Text className="text-foreground text-base font-bold">
                      ₹{bill.amount.toLocaleString('en-IN')}
                    </Text>
                    <View className="bg-tone-success rounded-full px-2.5 py-0.5">
                      <Text className="text-tone-success-ink text-xs font-semibold">Paid</Text>
                    </View>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          )}

          <TouchableOpacity
            onPress={() => router.push('/maintenance/bills' as any)}
            className="bg-card border border-card-border rounded-2xl py-4 items-center flex-row justify-center gap-2"
            style={cardShadow}
            accessibilityRole="button"
            accessibilityLabel="View all maintenance bills"
          >
            <Ionicons name="document-text" size={18} color={palette['primary-ink']} />
            <Text className="text-primary-500 text-base font-semibold">View All Bills</Text>
          </TouchableOpacity>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
