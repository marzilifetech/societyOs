import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { api } from '../../src/lib/api';

type Package = {
  id: string;
  courierName: string;
  /** Older payloads. */
  courier?: string;
  trackingNumber?: string | null;
  /** PackageStatus: PENDING (waiting at the gate) | COLLECTED */
  status: 'PENDING' | 'COLLECTED';
  arrivedAt: string;
};

const STATUS_META: Record<string, { bgClass: string; textClass: string; label: string }> = {
  PENDING: { bgClass: 'bg-tone-warning', textClass: 'text-tone-warning-ink', label: 'Arrived' },
  COLLECTED: { bgClass: 'bg-tone-success', textClass: 'text-tone-success-ink', label: 'Collected' },
};

export default function PackagesScreen() {
  const [refreshing, setRefreshing] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery<Package[]>({
    queryKey: ['packages'],
    queryFn: () => api.get<Package[]>('/packages/my'),
  });

  const handleRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="px-6 pt-4 pb-2 flex-row items-center">
        <TouchableOpacity
          onPress={() => router.back()}
          className="min-h-[52px] justify-center mr-3"
        >
          <Ionicons name="chevron-back" size={24} color={palette.foreground} />
        </TouchableOpacity>
        <View className="flex-1">
          <Text className="text-foreground text-2xl font-bold">Packages</Text>
          <Text className="text-muted-foreground text-sm mt-0.5">Your deliveries</Text>
        </View>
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
            <View key={i} className="bg-background rounded-2xl h-[100px] mb-3" />
          ))}

        {isError && (
          <View className="bg-background rounded-2xl border border-border p-6 items-center mt-4">
            <Text className="text-muted-foreground text-base mb-3">Could not load packages</Text>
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
              <Ionicons name="cube" size={32} color={palette['primary-ink']} />
            </View>
            <Text className="text-foreground font-semibold text-lg">No packages pending</Text>
            <Text className="text-muted-foreground text-sm text-center mt-2">
              Packages received at the gate will appear here
            </Text>
          </View>
        )}

        {data?.map((pkg: Package) => {
          const meta = STATUS_META[pkg.status] ?? STATUS_META.PENDING;
          return (
            <View key={pkg.id} className="bg-background rounded-2xl border border-border p-4 mb-3">
              <View className="flex-row items-start">
                <View className="w-11 h-11 rounded-2xl bg-primary-50 items-center justify-center mr-3">
                  <Ionicons name="cube" size={22} color={palette['primary-ink']} />
                </View>
                <View className="flex-1 mr-2">
                  <View className="flex-row justify-between items-start">
                    <Text className="text-foreground text-base font-bold flex-1 mr-2">
                      {pkg.courierName ?? pkg.courier}
                    </Text>
                    <View className={`${meta.bgClass} rounded-lg px-2.5 py-1`}>
                      <Text className={`${meta.textClass} text-xs font-bold`}>{meta.label}</Text>
                    </View>
                  </View>
                  <Text
                    className="text-muted-foreground text-sm mt-1"
                    style={{ fontFamily: 'monospace' }}
                  >
                    {pkg.trackingNumber}
                  </Text>
                  <View className="flex-row items-center mt-2">
                    <Ionicons name="time" size={12} color={palette['muted-foreground']} />
                    <Text className="text-muted-foreground text-xs ml-1">
                      Arrived{' '}
                      {new Date(pkg.arrivedAt).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </Text>
                  </View>
                </View>
              </View>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}
