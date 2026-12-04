import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { ErrorCard } from '../../src/components/ErrorCard';
import { useTheme } from '../../src/hooks/useTheme';
import { api } from '../../src/lib/api';
import { conciergeTypeLabel, isConciergeActive } from '../../src/utils/concierge';

type IoniconName = keyof typeof Ionicons.glyphMap;

type ConciergeRequest = {
  id: string;
  type?: string;
  description: string;
  status: string;
  scheduledTime?: string;
  /** Prisma Decimal — a string when set. */
  rating?: number | string | null;
};

const STATUS_META: Record<string, { bgClass: string; textClass: string; label: string }> = {
  PENDING: { bgClass: 'bg-tone-progress', textClass: 'text-tone-progress-ink', label: 'Pending' },
  ASSIGNED: { bgClass: 'bg-tone-warning', textClass: 'text-tone-warning-ink', label: 'Assigned' },
  ACCEPTED: { bgClass: 'bg-tone-warning', textClass: 'text-tone-warning-ink', label: 'Accepted' },
  IN_PROGRESS: {
    bgClass: 'bg-tone-warning',
    textClass: 'text-tone-warning-ink',
    label: 'In Progress',
  },
  COMPLETED: { bgClass: 'bg-tone-success', textClass: 'text-tone-success-ink', label: 'Completed' },
  CANCELLED: { bgClass: 'bg-tone-danger', textClass: 'text-tone-danger-ink', label: 'Cancelled' },
};

// Keyed by ConciergeRequestType.
const SERVICE_ICONS: Record<string, IoniconName> = {
  TAXI: 'car',
  COURIER: 'mail',
  PHARMACY: 'medkit',
  FORM_HELP: 'document-text',
  OTHER: 'notifications',
};

export default function ConciergeScreen() {
  const t = useTheme();
  const [refreshing, setRefreshing] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery<ConciergeRequest[]>({
    queryKey: ['concierge-requests'],
    queryFn: () => api.get<ConciergeRequest[]>('/concierge/my'),
  });

  const handleRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const active = data?.filter((r) => isConciergeActive(r.status)) ?? [];
  const history = data?.filter((r) => !isConciergeActive(r.status)) ?? [];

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
          <Text className="text-foreground text-2xl font-bold">Concierge</Text>
          <Text className="text-muted-foreground text-sm mt-0.5">Personal assistance services</Text>
        </View>
        <TouchableOpacity
          onPress={() => router.push('/concierge/new' as any)}
          className="min-h-[52px] justify-center bg-primary-500 rounded-2xl px-4"
        >
          <Text className="text-white font-bold text-sm">+ New</Text>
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
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 48 }}
      >
        {isLoading &&
          [1, 2, 3].map((i: any) => (
            <View key={i} className="bg-background rounded-2xl h-[100px] mb-3" />
          ))}

        {isError && (
          <ErrorCard
            message="Your concierge requests couldn't be loaded. Please try again — your requests are safe."
            onRetry={() => refetch()}
          />
        )}

        {!isLoading && !isError && data?.length === 0 && (
          <View className="items-center mt-12 px-6">
            <View className="w-16 h-16 rounded-2xl bg-primary-50 items-center justify-center mb-4">
              <Ionicons name="notifications" size={32} color={palette['primary-ink']} />
            </View>
            <Text className="text-foreground font-semibold text-lg">No requests yet</Text>
            <Text className="text-muted-foreground text-sm text-center mt-2">
              Tap + New to request concierge assistance
            </Text>
          </View>
        )}

        {active.length > 0 && (
          <>
            <Text className="text-muted-foreground text-xs font-semibold mb-2.5 mt-2">
              ACTIVE REQUESTS
            </Text>
            {active.map((r: any) => (
              <RequestCard key={r.id} request={r} icons={SERVICE_ICONS} />
            ))}
          </>
        )}

        {history.length > 0 && (
          <>
            <Text className="text-muted-foreground text-xs font-semibold mb-2.5 mt-4">HISTORY</Text>
            {history.map((r: any) => (
              <RequestCard key={r.id} request={r} icons={SERVICE_ICONS} />
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function RequestCard({
  request,
  icons,
}: {
  request: ConciergeRequest;
  icons: Record<string, IoniconName>;
}) {
  const meta = STATUS_META[request.status] ?? STATUS_META.PENDING;
  const iconName = icons[String(request.type ?? '').toUpperCase()] ?? 'notifications';
  const rating = Math.round(Number(request.rating ?? 0));
  return (
    <View className="bg-background rounded-2xl border border-border p-4 mb-2.5">
      <View className="flex-row items-start">
        <View className="w-11 h-11 rounded-2xl bg-primary-50 items-center justify-center mr-3">
          <Ionicons name={iconName} size={22} color={palette['primary-ink']} />
        </View>
        <View className="flex-1">
          <View className="flex-row justify-between items-start">
            <Text className="text-foreground text-base font-bold flex-1 mr-2">
              {conciergeTypeLabel(request.type)}
            </Text>
            <View className={`${meta.bgClass} rounded-lg px-2.5 py-1`}>
              <Text className={`${meta.textClass} text-xs font-bold`}>{meta.label}</Text>
            </View>
          </View>
          <Text className="text-muted-foreground text-sm mt-1" numberOfLines={2}>
            {request.description}
          </Text>
          {request.scheduledTime && (
            <View className="flex-row items-center mt-1.5">
              <Ionicons name="time" size={13} color={palette['muted-foreground']} />
              <Text className="text-muted-foreground text-xs ml-1">
                {new Date(request.scheduledTime).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </Text>
            </View>
          )}
          {rating > 0 && rating <= 5 && (
            <Text className="text-tone-progress-ink text-sm mt-1">
              {'★'.repeat(rating)}
              {'☆'.repeat(5 - rating)}
            </Text>
          )}
        </View>
      </View>
    </View>
  );
}
