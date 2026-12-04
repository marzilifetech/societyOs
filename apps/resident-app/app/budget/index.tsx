import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { api } from '../../src/lib/api';

type BudgetBreakdown = {
  category: string;
  allocated: number;
  spent: number;
  percentage: number;
};

type Budget = {
  year: number;
  totalBudget: number;
  spent: number;
  remaining: number;
  breakdown: BudgetBreakdown[];
};

const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = [CURRENT_YEAR, CURRENT_YEAR - 1, CURRENT_YEAR - 2];

function fmt(n: number) {
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `₹${(n / 1000).toFixed(0)}K`;
  return `₹${n}`;
}

export default function BudgetScreen() {
  const [year, setYear] = useState(CURRENT_YEAR);
  const [refreshing, setRefreshing] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery<Budget>({
    queryKey: ['society-budget', year],
    queryFn: () => api.get<Budget>(`/societies/budget?year=${year}`),
  });

  const handleRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const spentPct = data ? Math.min(100, Math.round((data.spent / data.totalBudget) * 100)) : 0;

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="px-6 pt-4 pb-2 flex-row items-center">
        <TouchableOpacity
          onPress={() => router.back()}
          className="w-10 h-10 items-center justify-center mr-2"
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={24} color={palette.foreground} />
        </TouchableOpacity>
        <Text className="text-2xl font-bold text-foreground flex-1">Society Budget</Text>
      </View>

      {/* Year selector */}
      <View className="flex-row px-6 gap-2.5 mb-2">
        {YEAR_OPTIONS.map((y) => (
          <TouchableOpacity
            key={y}
            onPress={() => setYear(y)}
            className={`rounded-xl px-4 py-2 min-h-[44px] justify-center border ${year === y ? 'bg-primary-500 border-primary-500' : 'bg-background border-border'}`}
          >
            <Text
              className={`font-semibold ${year === y ? 'text-white' : 'text-muted-foreground'}`}
            >
              {y}
            </Text>
          </TouchableOpacity>
        ))}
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
        {isLoading && (
          <>
            <View className="bg-background rounded-3xl h-40 mb-4" />
            {[1, 2, 3].map((i) => (
              <View key={i} className="bg-background rounded-2xl h-20 mb-3" />
            ))}
          </>
        )}

        {isError && (
          <View className="bg-background border border-border rounded-3xl p-6 items-center mt-4">
            <View className="w-16 h-16 rounded-2xl bg-primary-50 items-center justify-center mb-4">
              <Ionicons name="alert-circle" size={32} color={palette['primary-ink']} />
            </View>
            <Text className="text-muted-foreground text-base mb-3">Could not load budget</Text>
            <TouchableOpacity
              onPress={() => refetch()}
              className="bg-primary-500 rounded-2xl px-6 py-3"
            >
              <Text className="text-white font-semibold">Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {!isLoading && !isError && !data && (
          <View className="bg-background border border-border rounded-3xl p-8 items-center mt-10">
            <View className="w-16 h-16 rounded-2xl bg-primary-50 items-center justify-center mb-4">
              <Ionicons name="cash" size={32} color={palette['primary-ink']} />
            </View>
            <Text className="text-foreground text-lg font-semibold">Budget not published yet</Text>
            <Text className="text-muted-foreground text-sm text-center mt-2">
              The society hasn't published the {year} budget
            </Text>
          </View>
        )}

        {data && (
          <>
            {/* Summary card */}
            <View className="bg-background border border-border rounded-3xl p-5 mb-5 mt-2">
              <View className="flex-row items-center mb-1">
                <View className="w-9 h-9 rounded-xl bg-primary-100 items-center justify-center mr-2.5">
                  <Ionicons name="pie-chart" size={18} color={palette['primary-ink']} />
                </View>
                <Text className="text-xs font-bold text-muted-foreground tracking-wide">
                  TOTAL BUDGET {data.year}
                </Text>
              </View>
              <Text className="text-foreground text-3xl font-extrabold mb-4">
                {fmt(data.totalBudget)}
              </Text>

              {/* Progress bar */}
              <View className="bg-border rounded-lg h-2.5 mb-2.5 overflow-hidden">
                <View
                  className={`h-2.5 rounded-lg ${spentPct > 85 ? 'bg-destructive' : 'bg-primary-500'}`}
                  style={{ width: `${spentPct}%` }}
                />
              </View>

              <View className="flex-row justify-between">
                <View>
                  <Text className="text-muted-foreground text-xs">Spent</Text>
                  <Text className="text-foreground text-base font-bold">
                    {fmt(data.spent)}{' '}
                    <Text className="text-muted-foreground text-sm">({spentPct}%)</Text>
                  </Text>
                </View>
                <View className="items-end">
                  <Text className="text-muted-foreground text-xs">Remaining</Text>
                  <Text className="text-tone-success-ink text-base font-bold">
                    {fmt(data.remaining)}
                  </Text>
                </View>
              </View>
            </View>

            <View className="flex-row items-center mb-3">
              <Ionicons name="stats-chart" size={14} color={palette['muted-foreground']} />
              <Text className="text-muted-foreground text-xs font-bold ml-1.5 tracking-wide">
                BREAKDOWN
              </Text>
            </View>

            {data.breakdown?.length === 0 && (
              <Text className="text-muted-foreground text-sm text-center mt-4">
                No breakdown available
              </Text>
            )}

            {data.breakdown?.map((item: BudgetBreakdown) => {
              const pct = Math.min(100, Math.round(item.percentage));
              return (
                <View
                  key={item.category}
                  className="bg-background border border-border rounded-2xl p-4 mb-3"
                >
                  <View className="flex-row justify-between mb-2">
                    <Text className="text-foreground text-[15px] font-semibold">
                      {item.category}
                    </Text>
                    <Text className="text-muted-foreground text-sm">{pct}%</Text>
                  </View>
                  <View className="bg-border rounded-md h-1.5 mb-2 overflow-hidden">
                    <View
                      className="bg-primary-500 h-1.5 rounded-md"
                      style={{ width: `${pct}%` }}
                    />
                  </View>
                  <View className="flex-row justify-between">
                    <Text className="text-muted-foreground text-xs">
                      Allocated: <Text className="text-foreground">{fmt(item.allocated)}</Text>
                    </Text>
                    <Text className="text-muted-foreground text-xs">
                      Spent: <Text className="text-foreground">{fmt(item.spent)}</Text>
                    </Text>
                  </View>
                </View>
              );
            })}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
