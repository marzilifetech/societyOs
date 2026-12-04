import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View, TouchableOpacity, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { api } from '../../src/lib/api';

type Resolution = {
  id: string;
  title: string;
  description: string;
  votingDeadline: string;
  myVote?: string;
};

type Meeting = {
  id: string;
  title: string;
  date: string;
  status: string;
  resolutions: Resolution[];
};

const MEETING_STATUS_META: Record<string, { badgeClass: string; label: string }> = {
  UPCOMING: { badgeClass: 'bg-primary-50 text-primary-500', label: 'Upcoming' },
  ONGOING: { badgeClass: 'bg-tone-success text-tone-success-ink', label: 'Ongoing' },
  COMPLETED: { badgeClass: 'bg-muted text-muted-foreground', label: 'Completed' },
};

export default function AgmScreen() {
  const [refreshing, setRefreshing] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery<Meeting[]>({
    queryKey: ['agm-meetings'],
    queryFn: () => api.get<Meeting[]>('/agm/meetings'),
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
          className="min-h-[52px] justify-center mr-3 flex-row items-center"
        >
          <Ionicons name="chevron-back" size={20} color={palette['primary-ink']} />
          <Text className="text-primary-500 text-base ml-1">Back</Text>
        </TouchableOpacity>
        <View className="flex-1">
          <Text className="text-foreground text-3xl font-bold">AGM & Meetings</Text>
          <Text className="text-muted-foreground text-sm mt-0.5">
            Society meetings and resolutions
          </Text>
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
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 48 }}
      >
        {isLoading &&
          [1, 2].map((i: any) => (
            <View key={i} className="bg-background rounded-2xl mb-4" style={{ height: 160 }} />
          ))}

        {isError && (
          <View className="bg-background rounded-2xl border border-border p-6 items-center">
            <Text className="text-foreground text-base mb-3">Could not load meetings</Text>
            <TouchableOpacity
              onPress={() => refetch()}
              className="bg-primary-500 rounded-2xl px-6 py-3"
            >
              <Text className="text-white font-semibold">Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {!isLoading && !isError && data?.length === 0 && (
          <View className="bg-background rounded-2xl border border-border p-8 items-center mt-10">
            <View className="w-16 h-16 rounded-2xl bg-primary-50 items-center justify-center mb-4">
              <Ionicons name="business" size={32} color={palette['primary-ink']} />
            </View>
            <Text className="text-foreground text-lg font-semibold">No meetings scheduled</Text>
            <Text className="text-muted-foreground text-sm text-center mt-2">
              Upcoming AGM meetings will appear here
            </Text>
          </View>
        )}

        {data?.map((meeting: any) => {
          const meta = MEETING_STATUS_META[meeting.status] ?? MEETING_STATUS_META.UPCOMING;
          const openResolutions =
            meeting.resolutions?.filter(
              (r: any) => !r.myVote && new Date(r.votingDeadline) > new Date(),
            ) ?? [];
          const [bgClass, textClass] = meta.badgeClass.split(' ');
          return (
            <View
              key={meeting.id}
              className="bg-background rounded-2xl border border-border p-4 mb-4"
            >
              <View className="flex-row justify-between items-start mb-2">
                <View className="flex-1 mr-2.5">
                  <Text className="text-foreground text-lg font-bold">{meeting.title}</Text>
                  <View className="flex-row items-center mt-1">
                    <Ionicons
                      name="calendar-outline"
                      size={14}
                      color={palette['muted-foreground']}
                    />
                    <Text className="text-muted-foreground text-sm ml-1.5">
                      {new Date(meeting.date).toLocaleDateString('en-IN', {
                        weekday: 'short',
                        day: 'numeric',
                        month: 'long',
                        year: 'numeric',
                      })}
                    </Text>
                  </View>
                </View>
                <View className={`${bgClass} rounded-lg px-2.5 py-1`}>
                  <Text className={`${textClass} text-xs font-bold`}>{meta.label}</Text>
                </View>
              </View>

              {meeting.resolutions?.length > 0 && (
                <Text className="text-muted-foreground text-sm mb-2.5">
                  {meeting.resolutions.length} resolution
                  {meeting.resolutions.length !== 1 ? 's' : ''}
                  {openResolutions.length > 0
                    ? ` · ${openResolutions.length} awaiting your vote`
                    : ''}
                </Text>
              )}

              <TouchableOpacity
                onPress={() => router.push(`/agm/${meeting.id}` as any)}
                className={`rounded-2xl py-3 items-center min-h-[52px] justify-center flex-row ${
                  openResolutions.length > 0 ? 'bg-primary-500' : 'bg-card border border-border'
                }`}
              >
                <Text
                  className={`font-bold text-base ${openResolutions.length > 0 ? 'text-white' : 'text-foreground'}`}
                >
                  {openResolutions.length > 0
                    ? `Vote Now (${openResolutions.length})`
                    : 'View Details'}
                </Text>
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={openResolutions.length > 0 ? '#FFFFFF' : palette.foreground}
                  style={{ marginLeft: 4 }}
                />
              </TouchableOpacity>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}
