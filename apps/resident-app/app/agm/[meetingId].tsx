import { Ionicons } from '@expo/vector-icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, View, TouchableOpacity, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette, tones } from '@marzi/tokens/native';
import { plural } from '@marzi/ui-core';
import { Text } from '@marzi/ui-native';

import { api } from '../../src/lib/api';

type Resolution = {
  id: string;
  title: string;
  description: string;
  votingDeadline: string;
  myVote?: string;
  forCount?: number;
  againstCount?: number;
  abstainCount?: number;
};

type Meeting = {
  id: string;
  title: string;
  date: string;
  status: string;
  resolutions: Resolution[];
};

type IoniconName = keyof typeof Ionicons.glyphMap;

const VOTE_OPTIONS: {
  value: string;
  label: string;
  icon: IoniconName;
  bgClass: string;
  textClass: string;
  borderClass: string;
}[] = [
  {
    value: 'FOR',
    label: 'For',
    icon: 'checkmark-circle',
    bgClass: 'bg-tone-success',
    textClass: 'text-tone-success-ink',
    borderClass: 'border-success',
  },
  {
    value: 'AGAINST',
    label: 'Against',
    icon: 'close-circle',
    bgClass: 'bg-tone-danger',
    textClass: 'text-tone-danger-ink',
    borderClass: 'border-destructive',
  },
  {
    value: 'ABSTAIN',
    label: 'Abstain',
    icon: 'remove-circle',
    bgClass: 'bg-tone-progress',
    textClass: 'text-tone-progress-ink',
    borderClass: 'border-warning',
  },
];

export default function AGMMeetingScreen() {
  const { meetingId } = useLocalSearchParams<{ meetingId: string }>();
  const qc = useQueryClient();

  const {
    data: meetings,
    isLoading,
    isError,
    refetch,
  } = useQuery<Meeting[]>({
    queryKey: ['agm-meetings'],
    queryFn: () => api.get<Meeting[]>('/agm/meetings'),
  });

  const meeting = meetings?.find((m: any) => m.id === meetingId);

  const voteMutation = useMutation({
    mutationFn: ({ resolutionId, vote }: { resolutionId: string; vote: string }) =>
      api.post(`/agm/resolutions/${resolutionId}/vote`, { vote }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['agm-meetings'] }),
    onError: () => Alert.alert('Error', 'Could not submit vote. Please try again.'),
  });

  if (isLoading) {
    return (
      <SafeAreaView className="flex-1 bg-background items-center justify-center">
        <Text className="text-muted-foreground text-base">Loading…</Text>
      </SafeAreaView>
    );
  }

  if (isError || !meeting) {
    return (
      <SafeAreaView className="flex-1 bg-background items-center justify-center px-6">
        <Text className="text-foreground text-base mb-4">Could not load meeting</Text>
        <TouchableOpacity
          onPress={() => refetch()}
          className="bg-primary-500 rounded-2xl px-6 py-3"
        >
          <Text className="text-white font-semibold">Retry</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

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
          <Text className="text-foreground text-xl font-bold" numberOfLines={1}>
            {meeting.title}
          </Text>
          <Text className="text-muted-foreground text-xs mt-0.5">
            {new Date(meeting.date).toLocaleDateString('en-IN', {
              weekday: 'short',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </Text>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 48 }}
      >
        {meeting.resolutions.length === 0 && (
          <View className="bg-background rounded-2xl border border-border p-8 items-center mt-5">
            <View className="w-16 h-16 rounded-2xl bg-primary-50 items-center justify-center mb-4">
              <Ionicons name="people" size={32} color={palette['primary-ink']} />
            </View>
            <Text className="text-foreground text-base">No resolutions for this meeting</Text>
          </View>
        )}

        {meeting.resolutions.map((resolution: any, idx: any) => {
          const deadline = new Date(resolution.votingDeadline);
          const isOpen = !resolution.myVote && deadline > new Date();
          const isPast = deadline <= new Date();
          const total =
            (resolution.forCount ?? 0) +
            (resolution.againstCount ?? 0) +
            (resolution.abstainCount ?? 0);

          return (
            <View
              key={resolution.id}
              className="bg-background rounded-2xl border border-border p-4 mb-4"
            >
              <Text className="text-muted-foreground text-xs font-semibold mb-1.5">
                RESOLUTION {idx + 1}
              </Text>
              <Text className="text-foreground text-base font-bold mb-2">{resolution.title}</Text>
              <Text className="text-muted-foreground text-sm leading-5 mb-3">
                {resolution.description}
              </Text>

              <Text className="text-muted-foreground text-xs mb-3">
                Voting deadline:{' '}
                {deadline.toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </Text>

              {resolution.myVote && (
                <View className="mb-3 flex-row items-center">
                  <Ionicons name="checkmark-circle" size={16} color={tones.success.ink} />
                  <Text className="text-muted-foreground text-sm ml-1.5">
                    Your vote:{' '}
                    <Text className="text-foreground font-bold">{resolution.myVote}</Text>
                  </Text>
                </View>
              )}

              {isOpen && (
                <View className="flex-row" style={{ gap: 8 }}>
                  {VOTE_OPTIONS.map((opt) => (
                    <TouchableOpacity
                      key={opt.value}
                      onPress={() =>
                        voteMutation.mutate({ resolutionId: resolution.id, vote: opt.value })
                      }
                      disabled={voteMutation.isPending}
                      className={`flex-1 rounded-xl py-2.5 items-center min-h-[52px] justify-center border ${opt.bgClass} ${opt.borderClass}`}
                    >
                      <Ionicons
                        name={opt.icon}
                        size={18}
                        color={
                          opt.value === 'FOR'
                            ? tones.success.ink
                            : opt.value === 'AGAINST'
                              ? tones.danger.ink
                              : tones.progress.ink
                        }
                      />
                      <Text className={`font-bold text-xs mt-0.5 ${opt.textClass}`}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {isPast && !resolution.myVote && (
                <Text className="text-muted-foreground text-sm italic">
                  Voting period has ended
                </Text>
              )}

              {total > 0 && (
                <View className="mt-3 border-t border-border pt-3">
                  <Text className="text-muted-foreground text-xs mb-2">
                    RESULTS ({plural(total, 'vote')})
                  </Text>
                  <View className="flex-row" style={{ gap: 12 }}>
                    <Text className="text-tone-success-ink text-sm font-semibold">
                      For: {resolution.forCount ?? 0}
                    </Text>
                    <Text className="text-tone-danger-ink text-sm font-semibold">
                      Against: {resolution.againstCount ?? 0}
                    </Text>
                    <Text className="text-tone-progress-ink text-sm font-semibold">
                      Abstain: {resolution.abstainCount ?? 0}
                    </Text>
                  </View>
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}
