import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { SkeletonPlaceholder } from '../../src/components/common/SkeletonPlaceholder';
import { api } from '../../src/lib/api';
import { avatarBg } from '../../src/lib/vendorConfig';

type Vendor = {
  id: string;
  name: string;
  category: string;
  phone: string;
};

const CATEGORIES = ['All', 'Grocery', 'Pharmacy', 'Dairy', 'Bakery', 'Vegetables'];

export default function VendorsScreen() {
  const [filter, setFilter] = useState('All');
  const [refreshing, setRefreshing] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery<Vendor[]>({
    queryKey: ['vendors'],
    queryFn: () => api.get<Vendor[]>('/vendors'),
  });

  const handleRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  // Stored categories are upper-case (GROCERY, PHARMACY, …); chips are labels.
  const filtered =
    filter === 'All'
      ? data
      : data?.filter((v: Vendor) => (v.category ?? '').toUpperCase() === filter.toUpperCase());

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
        <Text className="text-2xl font-bold text-foreground flex-1">Vendors</Text>
      </View>

      {/* Category filters */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 8, gap: 10 }}
        style={{ flexGrow: 0 }}
      >
        {CATEGORIES.map((cat) => (
          <TouchableOpacity
            key={cat}
            onPress={() => setFilter(cat)}
            className={`rounded-xl px-4 py-2 min-h-[44px] justify-center border ${filter === cat ? 'bg-primary-500 border-primary-500' : 'bg-background border-border'}`}
          >
            <Text
              className={`font-semibold text-sm ${filter === cat ? 'text-white' : 'text-muted-foreground'}`}
            >
              {cat}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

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
          <SkeletonPlaceholder count={4} height={90} className="bg-muted" borderRadius={20} />
        )}

        {isError && (
          <View className="bg-background border border-border rounded-3xl p-6 items-center mt-4">
            <View className="w-16 h-16 rounded-2xl bg-primary-50 items-center justify-center mb-4">
              <Ionicons name="alert-circle" size={32} color={palette['primary-ink']} />
            </View>
            <Text className="text-muted-foreground text-base mb-3">Could not load vendors</Text>
            <TouchableOpacity
              onPress={() => refetch()}
              className="bg-primary-500 rounded-2xl px-6 py-3"
            >
              <Text className="text-white font-semibold">Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {!isLoading && !isError && filtered?.length === 0 && (
          <View className="bg-background border border-border rounded-3xl p-8 items-center mt-8">
            <View className="w-16 h-16 rounded-2xl bg-primary-50 items-center justify-center mb-4">
              <Ionicons name="storefront" size={32} color={palette['primary-ink']} />
            </View>
            <Text className="text-foreground text-lg font-semibold">No vendors found</Text>
            <Text className="text-muted-foreground text-sm text-center mt-2">
              {filter === 'All' ? 'No vendors available yet' : `No ${filter} vendors registered`}
            </Text>
          </View>
        )}

        {filtered?.map((vendor: Vendor) => {
          return (
            <TouchableOpacity
              key={vendor.id}
              onPress={() => router.push(`/vendors/${vendor.id}` as any)}
              className="bg-background border border-border rounded-3xl p-4 mb-3 flex-row items-center min-h-[80px]"
              activeOpacity={0.7}
            >
              {/* Avatar */}
              <View
                style={{ backgroundColor: avatarBg(vendor.name) }}
                className="w-12 h-12 rounded-xl items-center justify-center mr-3.5"
              >
                <Text className="text-white text-xl font-extrabold">
                  {vendor.name.charAt(0).toUpperCase()}
                </Text>
              </View>

              <View className="flex-1">
                <View className="flex-row items-center gap-2 mb-1 flex-wrap">
                  <Text className="text-foreground text-base font-bold">{vendor.name}</Text>
                  <View className="bg-primary-50 rounded-md px-2 py-0.5">
                    <Text className="text-primary-500 text-[11px] font-bold">
                      {vendor.category}
                    </Text>
                  </View>
                </View>
                <View className="flex-row items-center gap-1.5">
                  <Ionicons name="call" size={12} color={palette['muted-foreground']} />
                  <Text className="text-muted-foreground text-[13px]">{vendor.phone}</Text>
                </View>
              </View>

              <Ionicons name="chevron-forward" size={20} color={palette['muted-foreground']} />
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}
