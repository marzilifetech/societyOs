import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { api } from '../../src/lib/api';

type InfraItem = {
  id: string;
  name: string;
  /** InfrastructureType: LIFT | POWER | WATER | GENERATOR | WIFI */
  type: string;
  /** InfrastructureStatus */
  status: 'OPERATIONAL' | 'MAINTENANCE' | 'FAULT';
  updatedAt: string;
};

const STATUS_META: Record<string, { bgClass: string; textClass: string; label: string }> = {
  OPERATIONAL: {
    bgClass: 'bg-tone-success',
    textClass: 'text-tone-success-ink',
    label: 'Operational',
  },
  MAINTENANCE: {
    bgClass: 'bg-tone-progress',
    textClass: 'text-tone-progress-ink',
    label: 'Under Maintenance',
  },
  FAULT: { bgClass: 'bg-tone-danger', textClass: 'text-tone-danger-ink', label: 'Fault' },
};
// Never show an unrecognised status as "Operational".
const UNKNOWN_STATUS = {
  bgClass: 'bg-muted',
  textClass: 'text-muted-foreground',
  label: 'Unknown',
};

const TYPE_LABEL: Record<string, string> = {
  LIFT: 'Lift',
  POWER: 'Power',
  WATER: 'Water',
  GENERATOR: 'Generator',
  WIFI: 'Wi-Fi',
};

export default function InfrastructureScreen() {
  const [refreshing, setRefreshing] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery<InfraItem[]>({
    queryKey: ['infrastructure'],
    queryFn: () => api.get<InfraItem[]>('/infrastructure/status'),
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
          className="p-2 -ml-2 mr-2"
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={24} color={palette.foreground} />
        </TouchableOpacity>
        <View className="flex-1">
          <Text className="text-2xl font-bold text-foreground">Infrastructure</Text>
          <Text className="text-sm text-muted-foreground mt-0.5">Society systems status</Text>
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
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 80, paddingTop: 8 }}
      >
        {isLoading &&
          [1, 2, 3, 4].map((i) => (
            <View
              key={i}
              className="bg-background border border-border rounded-2xl mb-3"
              style={{ height: 90 }}
            />
          ))}

        {isError && (
          <View className="bg-background border border-border rounded-2xl p-6 items-center mt-4">
            <Text className="text-base text-muted-foreground mb-3">
              Could not load infrastructure status
            </Text>
            <TouchableOpacity
              onPress={() => refetch()}
              className="bg-primary-500 rounded-xl px-6 py-3"
            >
              <Text className="text-white font-semibold">Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {!isLoading && !isError && data?.length === 0 && (
          <View className="bg-background border border-border rounded-2xl p-8 items-center mt-10">
            <View className="w-16 h-16 rounded-full bg-primary-50 items-center justify-center mb-3">
              <Ionicons name="business" size={32} color={palette['primary-ink']} />
            </View>
            <Text className="text-lg font-semibold text-foreground">No infrastructure data</Text>
            <Text className="text-sm text-muted-foreground text-center mt-1">
              Society systems will appear here
            </Text>
          </View>
        )}

        {data?.map((item: InfraItem) => {
          const meta = STATUS_META[item.status] ?? UNKNOWN_STATUS;
          return (
            <View key={item.id} className="bg-background border border-border rounded-2xl p-4 mb-3">
              <View className="flex-row justify-between items-start">
                <View className="flex-row items-center flex-1 mr-3">
                  <View className="w-10 h-10 rounded-xl bg-primary-50 items-center justify-center mr-3">
                    <Ionicons name="construct" size={20} color={palette['primary-ink']} />
                  </View>
                  <View className="flex-1">
                    <Text className="text-base font-bold text-foreground">{item.name}</Text>
                    <View className="flex-row items-center mt-1">
                      <View className="bg-primary-50 rounded-md px-2 py-0.5">
                        <Text className="text-primary-500 text-xs font-semibold">
                          {TYPE_LABEL[item.type] ?? item.type}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>
                <View className={`rounded-full px-2.5 py-1 ${meta.bgClass}`}>
                  <Text className={`text-xs font-bold ${meta.textClass}`}>{meta.label}</Text>
                </View>
              </View>
              <Text className="text-xs text-muted-foreground mt-2.5">
                Updated{' '}
                {new Date(item.updatedAt).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </Text>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}
