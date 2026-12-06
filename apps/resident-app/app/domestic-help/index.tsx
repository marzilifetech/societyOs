import { Ionicons } from '@expo/vector-icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View, TouchableOpacity, RefreshControl, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette, tones } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { api } from '../../src/lib/api';
import { todayAttendance, type AttendanceRow } from '../../src/utils/attendance';
import { localDateString } from '../../src/utils/date';
import { domesticHelpRoleLabel } from '../../src/utils/labels';

type DomesticHelp = {
  id: string;
  name: string;
  role: string;
  photo?: string;
  /** Not returned by the list endpoint today; used when present. */
  attendance?: AttendanceRow[];
  /** From the list endpoint: true came, false absent, null not marked today. */
  presentToday?: boolean | null;
};

export default function DomesticHelpScreen() {
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  // The list doesn't carry attendance, so remember what was marked here today.
  const [markedToday, setMarkedToday] = useState<Record<string, boolean>>({});

  const { data, isLoading, isError, refetch } = useQuery<DomesticHelp[]>({
    queryKey: ['domestic-help'],
    queryFn: () => api.get<DomesticHelp[]>('/domestic-help'),
  });

  const { mutate: markAttendance } = useMutation({
    mutationFn: ({ id, present }: { id: string; present: boolean }) =>
      api.post(`/domestic-help/${id}/attendance`, {
        date: localDateString(),
        status: present ? 'PRESENT' : 'ABSENT',
      }),
    onSuccess: (_res, { id, present }) => {
      setMarkedToday((prev) => ({ ...prev, [id]: present }));
      qc.invalidateQueries({ queryKey: ['domestic-help'] });
    },
    onError: (err: Error) => Alert.alert('Error', err.message ?? 'Could not mark attendance.'),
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
          style={{ minHeight: 48, justifyContent: 'center', marginRight: 12 }}
        >
          <Ionicons name="chevron-back" size={24} color={palette['primary-ink']} />
        </TouchableOpacity>
        <Text className="text-2xl font-bold text-foreground flex-1">Domestic Help</Text>
        <TouchableOpacity
          onPress={() => router.push('/domestic-help/add' as any)}
          className="bg-primary-500 rounded-xl px-4 py-3 flex-row items-center gap-1"
          style={{ minHeight: 48 }}
        >
          <Ionicons name="add" size={18} color="#fff" />
          <Text className="text-white font-semibold text-sm">Add</Text>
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
        <Text className="text-muted-foreground text-sm mt-2 mb-4">
          Today's attendance — tap to mark
        </Text>

        {isLoading &&
          [1, 2, 3].map((i) => (
            <View key={i} className="bg-background border border-border rounded-2xl h-24 mb-3" />
          ))}

        {isError && (
          <View className="bg-background border border-border rounded-2xl p-6 items-center">
            <Text className="text-muted-foreground text-base mb-3">Could not load staff</Text>
            <TouchableOpacity
              onPress={() => refetch()}
              className="bg-primary-500 rounded-xl px-6 py-3"
            >
              <Text className="text-white font-semibold">Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {data?.length === 0 && (
          <View className="bg-background border border-border rounded-2xl p-8 items-center">
            <View className="w-16 h-16 rounded-2xl bg-primary-50 items-center justify-center mb-4">
              <Ionicons name="people" size={32} color={palette['primary-ink']} />
            </View>
            <Text className="text-foreground text-base font-semibold mb-2">
              No domestic help registered
            </Text>
            <Text className="text-muted-foreground text-sm text-center">
              Tap + Add to register a helper
            </Text>
          </View>
        )}

        {data?.map((person) => {
          const today = todayAttendance(person.attendance);
          const present: boolean | null =
            markedToday[person.id] ??
            person.presentToday ??
            (today === 'PRESENT' ? true : today === 'ABSENT' ? false : null);
          const statusBadge =
            present === true
              ? { bg: 'bg-tone-success', text: 'text-tone-success-ink', label: 'Present' }
              : present === false
                ? { bg: 'bg-tone-danger', text: 'text-tone-danger-ink', label: 'Absent' }
                : null;
          return (
            <View
              key={person.id}
              className="bg-background border border-border rounded-2xl px-4 py-4 mb-3"
            >
              <View className="flex-row items-center mb-3">
                {/* Avatar */}
                <View className="w-12 h-12 rounded-full bg-primary-50 items-center justify-center mr-3">
                  <Ionicons name="person" size={24} color={palette['primary-ink']} />
                </View>
                <TouchableOpacity
                  className="flex-1"
                  onPress={() => router.push(`/domestic-help/${person.id}` as any)}
                >
                  <Text className="text-foreground text-base font-bold">{person.name}</Text>
                  <Text className="text-muted-foreground text-sm">
                    {domesticHelpRoleLabel(person.role)}
                  </Text>
                </TouchableOpacity>

                {statusBadge && (
                  <View className={`rounded-full px-2.5 py-1 ${statusBadge.bg}`}>
                    <Text className={`text-xs font-medium ${statusBadge.text}`}>
                      {statusBadge.label}
                    </Text>
                  </View>
                )}
              </View>

              <View className="flex-row gap-3">
                <TouchableOpacity
                  onPress={() => markAttendance({ id: person.id, present: true })}
                  className="flex-1 rounded-xl py-3 items-center flex-row justify-center gap-1"
                  style={{
                    minHeight: 48,
                    backgroundColor: present === true ? tones.success.surface : palette.background,
                    borderWidth: 1,
                    borderColor: present === true ? '#22C55E' : palette.border,
                  }}
                >
                  <Ionicons
                    name="checkmark-circle"
                    size={16}
                    color={present === true ? tones.success.ink : palette['muted-foreground']}
                  />
                  <Text
                    className="text-sm font-semibold"
                    style={{
                      color: present === true ? tones.success.ink : palette['muted-foreground'],
                    }}
                  >
                    Present
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => markAttendance({ id: person.id, present: false })}
                  className="flex-1 rounded-xl py-3 items-center flex-row justify-center gap-1"
                  style={{
                    minHeight: 48,
                    backgroundColor: present === false ? tones.danger.surface : palette.background,
                    borderWidth: 1,
                    borderColor: present === false ? '#EF4444' : palette.border,
                  }}
                >
                  <Ionicons
                    name="close-circle"
                    size={16}
                    color={present === false ? tones.danger.ink : palette['muted-foreground']}
                  />
                  <Text
                    className="text-sm font-semibold"
                    style={{
                      color: present === false ? tones.danger.ink : palette['muted-foreground'],
                    }}
                  >
                    Absent
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}
