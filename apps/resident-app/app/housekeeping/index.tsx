import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { api } from '../../src/lib/api';

type HousekeepingRequest = {
  id: string;
  type: string;
  scheduledAt: string;
  status: 'PENDING' | 'CONFIRMED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
};

const STATUS_META: Record<string, { bgClass: string; textClass: string; label: string }> = {
  PENDING: { bgClass: 'bg-tone-progress', textClass: 'text-tone-progress-ink', label: 'Pending' },
  CONFIRMED: { bgClass: 'bg-tone-info', textClass: 'text-tone-info-ink', label: 'Confirmed' },
  IN_PROGRESS: {
    bgClass: 'bg-tone-warning',
    textClass: 'text-tone-warning-ink',
    label: 'In Progress',
  },
  COMPLETED: { bgClass: 'bg-tone-success', textClass: 'text-tone-success-ink', label: 'Completed' },
  CANCELLED: { bgClass: 'bg-tone-danger', textClass: 'text-tone-danger-ink', label: 'Cancelled' },
};

const STATUS_ORDER = ['PENDING', 'CONFIRMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];

export default function HousekeepingScreen() {
  const [refreshing, setRefreshing] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery<HousekeepingRequest[]>({
    queryKey: ['housekeeping'],
    queryFn: () => api.get<HousekeepingRequest[]>('/housekeeping'),
  });

  const handleRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const grouped = STATUS_ORDER.reduce<Record<string, HousekeepingRequest[]>>((acc, s) => {
    const items = (data ?? []).filter((r: HousekeepingRequest) => r.status === s);
    if (items.length > 0) acc[s] = items;
    return acc;
  }, {});

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="px-6 pt-4 pb-2 flex-row items-center">
        <TouchableOpacity
          onPress={() => router.back()}
          className="mr-3 min-h-[48px] justify-center"
        >
          <Ionicons name="chevron-back" size={24} color={palette.foreground} />
        </TouchableOpacity>
        <Text className="text-2xl font-bold text-foreground flex-1">Housekeeping</Text>
        <TouchableOpacity
          onPress={() => router.push('/housekeeping/new' as any)}
          className="bg-primary-500 rounded-xl px-4 min-h-[48px] justify-center"
        >
          <Text className="text-white font-bold text-sm">+ Book</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={palette['primary-ink']}
          />
        }
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 80 }}
      >
        {isLoading &&
          [1, 2, 3].map((i) => (
            <View key={i} className="bg-background rounded-2xl h-[90px] mb-3" />
          ))}

        {isError && (
          <View className="bg-background rounded-2xl border border-border p-6 items-center">
            <Text className="text-muted-foreground text-base mb-3">Could not load requests</Text>
            <TouchableOpacity
              onPress={() => refetch()}
              className="bg-primary-500 rounded-2xl px-6 py-3 min-h-[48px] justify-center"
            >
              <Text className="text-white font-semibold">Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {!isLoading && !isError && data?.length === 0 && (
          <View className="items-center mt-12 px-6">
            <View className="w-16 h-16 rounded-2xl bg-primary-50 items-center justify-center mb-4">
              <Ionicons name="sparkles" size={32} color={palette['primary-ink']} />
            </View>
            <Text className="text-foreground font-semibold text-lg">No housekeeping requests</Text>
            <Text className="text-muted-foreground text-sm text-center mt-2">
              Tap "+ Book" to schedule a cleaning
            </Text>
          </View>
        )}

        {Object.entries(grouped).map(([status, items]) => {
          const meta = STATUS_META[status];
          return (
            <View key={status} className="mb-2">
              <View className="flex-row items-center mb-2 mt-4">
                <View className={`${meta.bgClass} rounded-lg px-2.5 py-1`}>
                  <Text className={`${meta.textClass} text-xs font-bold`}>
                    {meta.label.toUpperCase()}
                  </Text>
                </View>
                <Text className="text-muted-foreground text-xs ml-2">{items.length}</Text>
              </View>
              {items.map((req) => (
                <View
                  key={req.id}
                  className="bg-background rounded-2xl border border-border p-4 mb-2.5"
                >
                  <View className="flex-row justify-between items-center">
                    <View className="flex-row items-center flex-1">
                      <View className="w-9 h-9 rounded-lg bg-primary-50 items-center justify-center mr-3">
                        <Ionicons name="home" size={18} color={palette['primary-ink']} />
                      </View>
                      <Text className="text-foreground text-base font-semibold flex-1">
                        {req.type}
                      </Text>
                    </View>
                    <View className={`${meta.bgClass} rounded-lg px-2.5 py-1`}>
                      <Text className={`${meta.textClass} text-xs font-bold`}>{meta.label}</Text>
                    </View>
                  </View>
                  <View className="flex-row items-center mt-2">
                    <Ionicons name="calendar" size={14} color={palette['muted-foreground']} />
                    <Text className="text-muted-foreground text-sm ml-1.5">
                      {new Date(req.scheduledAt).toLocaleString('en-IN', {
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}
