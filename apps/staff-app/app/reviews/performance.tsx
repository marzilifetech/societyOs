import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { View, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Text } from '@marzi/ui-native';

import { TrendChart } from '../../src/components/review/TrendChart';
import { api } from '../../src/lib/api';

/**
 * As GET /staff/performance returns it (StaffService.getMyPerformance). The
 * screen read other fields — totalTasks, completionRate, a nested rank, a
 * plain number array — and showed "#", "of", 0 tasks, 0% and a flat line.
 */
type Performance = {
  avgRating: number;
  /** How many reviews the average is over. */
  count: number;
  trend30d: Array<{ day: string; avg: number }>;
  /** 1-based rank by average rating in the society; 0 when there is none. */
  leaderboardRank: number;
  leaderboardSize: number;
};

const TIPS = [
  {
    icon: '⏱️',
    title: 'Respond faster',
    body: 'Accept tasks within 5 minutes to boost your rating.',
  },
  {
    icon: '📸',
    title: 'Add before/after photos',
    body: 'Photos build resident trust and reduce disputes.',
  },
  {
    icon: '🗒️',
    title: 'Leave clear notes',
    body: 'A short summary of what you did improves feedback.',
  },
];

export default function PerformanceScreen() {
  const { data, isLoading } = useQuery({
    queryKey: ['my-performance'],
    queryFn: () =>
      api.get<Performance>('/staff/performance').catch((e) => {
        console.warn('[performance] fetch failed', e?.message);
        return null;
      }),
  });

  return (
    <SafeAreaView className="flex-1 bg-gray-50">
      <ScrollView showsVerticalScrollIndicator={false}>
        <View className="px-6 pt-4 pb-8">
          <TouchableOpacity onPress={() => router.back()}>
            <Text className="text-primary-500 text-base mb-4">← Back</Text>
          </TouchableOpacity>
          <Text className="text-2xl font-bold text-gray-900 mb-1">Performance</Text>
          <Text className="text-gray-500 mb-4">Your trends and stats</Text>

          {isLoading ? (
            <ActivityIndicator color="#821A52" />
          ) : !data ? (
            <View className="bg-white rounded-2xl p-6 items-center">
              <Text className="text-4xl mb-2">📈</Text>
              <Text className="text-gray-400 text-sm">Performance data unavailable</Text>
            </View>
          ) : (
            <>
              {/* Trend chart */}
              <View className="bg-white rounded-2xl p-4 mb-4">
                <Text className="text-sm font-semibold text-gray-700 mb-3">
                  30-Day Rating Trend
                </Text>
                <TrendChart data={(data.trend30d ?? []).map((d) => d.avg)} />
              </View>

              {/* Stat row */}
              <View className="flex-row gap-2 mb-4">
                <View className="flex-1 bg-white rounded-2xl p-3 items-center">
                  <Text className="text-xl font-bold text-gray-900">{data.count ?? 0}</Text>
                  <Text className="text-[10px] text-gray-500 mt-1">Reviews</Text>
                </View>
                <View className="flex-1 bg-white rounded-2xl p-3 items-center">
                  <Text className="text-xl font-bold text-gray-900">
                    {(data.avgRating ?? 0).toFixed(1)}
                  </Text>
                  <Text className="text-[10px] text-gray-500 mt-1">Avg Rating</Text>
                </View>
                {/* A ternary, not &&: a rank of 0 would render a bare 0 outside <Text>. */}
                {data.leaderboardRank > 0 ? (
                  <View className="flex-1 bg-white rounded-2xl p-3 items-center">
                    <Text className="text-xl font-bold text-primary-600">
                      #{data.leaderboardRank}
                    </Text>
                    <Text className="text-[10px] text-gray-500 mt-1">
                      of {data.leaderboardSize}
                    </Text>
                  </View>
                ) : null}
              </View>
            </>
          )}

          {/* Improvement tips */}
          <Text className="text-sm font-semibold text-gray-700 mb-2 mt-2">Tips to Improve</Text>
          {TIPS.map((t) => (
            <View key={t.title} className="bg-white rounded-2xl p-4 mb-2 flex-row items-start">
              <Text className="text-2xl mr-3">{t.icon}</Text>
              <View className="flex-1">
                <Text className="text-sm font-semibold text-gray-900">{t.title}</Text>
                <Text className="text-xs text-gray-500 mt-0.5 leading-4">{t.body}</Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
