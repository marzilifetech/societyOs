import { Ionicons } from '@expo/vector-icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  ScrollView,
  View,
  TouchableOpacity,
  Alert,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette, tones } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { api } from '../../src/lib/api';
import {
  attendanceByDate,
  type AttendanceRow,
  type AttendanceStatus,
} from '../../src/utils/attendance';
import { domesticHelpRoleLabel } from '../../src/utils/labels';

type DomHelper = {
  id: string;
  name: string;
  role: string;
  phone: string;
  gateAccess?: boolean;
  photoUri?: string;
  lastPayment?: { amount: number; date: string };
  /** Last 30 attendance rows, newest first. */
  attendance?: AttendanceRow[];
};

const DOT_COLOR: Record<AttendanceStatus, string> = {
  PRESENT: '#22C55E',
  ABSENT: '#EF4444',
  HALF_DAY: '#F59E0B',
  HOLIDAY: '#9CA3AF',
};

function AttendanceCalendar({ attendance }: { attendance: Record<string, AttendanceStatus> }) {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);
  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
  const thisMonth = Object.entries(attendance)
    .filter(([date]) => date.startsWith(monthPrefix))
    .map(([, status]) => status);
  const present = thisMonth.filter((v) => v === 'PRESENT').length;
  const halfDay = thisMonth.filter((v) => v === 'HALF_DAY').length;
  const absent = thisMonth.filter((v) => v === 'ABSENT').length;
  const holiday = thisMonth.filter((v) => v === 'HOLIDAY').length;

  return (
    <View className="bg-background border border-border rounded-2xl p-4 mb-4">
      <Text className="text-foreground text-base font-bold mb-3">
        {now.toLocaleString('default', { month: 'long', year: 'numeric' })}
      </Text>
      <View className="flex-row flex-wrap gap-2 mb-3">
        {days.map((day) => {
          const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
          const status = attendance[key];
          return (
            <View key={day} className="items-center" style={{ width: 36 }}>
              <Text className="text-muted-foreground text-xs mb-1">{day}</Text>
              <View
                className="w-3 h-3 rounded-full"
                style={{ backgroundColor: status ? DOT_COLOR[status] : palette.border }}
              />
            </View>
          );
        })}
      </View>
      <View className="flex-row flex-wrap gap-4">
        <View className="flex-row items-center gap-1">
          <View className="w-2 h-2 rounded-full" style={{ backgroundColor: '#22C55E' }} />
          <Text className="text-muted-foreground text-xs">Present: {present}</Text>
        </View>
        {halfDay > 0 && (
          <View className="flex-row items-center gap-1">
            <View className="w-2 h-2 rounded-full" style={{ backgroundColor: '#F59E0B' }} />
            <Text className="text-muted-foreground text-xs">Half day: {halfDay}</Text>
          </View>
        )}
        <View className="flex-row items-center gap-1">
          <View className="w-2 h-2 rounded-full" style={{ backgroundColor: palette.destructive }} />
          <Text className="text-muted-foreground text-xs">Absent: {absent}</Text>
        </View>
        <View className="flex-row items-center gap-1">
          <View className="w-2 h-2 rounded-full" style={{ backgroundColor: '#9CA3AF' }} />
          <Text className="text-muted-foreground text-xs">Holiday: {holiday}</Text>
        </View>
      </View>
    </View>
  );
}

export default function DomesticHelpDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const [showSalary, setShowSalary] = useState(false);
  const [salaryAmount, setSalaryAmount] = useState('');

  const { data, isLoading, isError, refetch } = useQuery<DomHelper>({
    queryKey: ['domestic-help', id],
    queryFn: () => api.get<DomHelper>(`/domestic-help/${id}`),
  });

  const { mutate: remove, isPending: removing } = useMutation({
    mutationFn: () => api.delete(`/domestic-help/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['domestic-help'] });
      router.back();
    },
    onError: (err: Error) => Alert.alert('Error', err.message ?? 'Could not remove.'),
  });

  const salaryMutation = useMutation({
    mutationFn: (amount: number) => api.post(`/domestic-help/${id}/salary`, { amount }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['domestic-help', id] });
      qc.invalidateQueries({ queryKey: ['domestic-help'] });
      setShowSalary(false);
      setSalaryAmount('');
      Alert.alert('Logged', 'Salary payment recorded.');
    },
    onError: (err: Error) => Alert.alert('Error', err.message ?? 'Could not log salary.'),
  });

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="px-6 pt-4 pb-2 flex-row items-center">
        <TouchableOpacity
          onPress={() => router.back()}
          style={{ minHeight: 48, justifyContent: 'center', marginRight: 12 }}
        >
          <Ionicons name="chevron-back" size={24} color={palette['primary-ink']} />
        </TouchableOpacity>
        <Text className="text-xl font-bold text-foreground flex-1">{data?.name ?? 'Helper'}</Text>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 24, paddingBottom: 48 }}
        showsVerticalScrollIndicator={false}
      >
        {isLoading && (
          <>
            <View className="bg-background border border-border rounded-2xl h-32 mb-4" />
            <View className="bg-background border border-border rounded-2xl h-48 mb-4" />
          </>
        )}
        {isError && (
          <View className="bg-background border border-border rounded-2xl p-6 items-center">
            <Text className="text-muted-foreground mb-3">Could not load data</Text>
            <TouchableOpacity
              onPress={() => refetch()}
              className="bg-primary-500 rounded-xl px-6 py-3"
            >
              <Text className="text-white font-semibold">Retry</Text>
            </TouchableOpacity>
          </View>
        )}
        {data && (
          <>
            {/* Profile card */}
            <View className="bg-background border border-border rounded-2xl p-4 flex-row items-center mb-4">
              <View className="w-16 h-16 rounded-full bg-primary-50 items-center justify-center mr-4">
                <Ionicons name="person" size={32} color={palette['primary-ink']} />
              </View>
              <View className="flex-1">
                <Text className="text-foreground text-xl font-bold">{data.name}</Text>
                <Text className="text-muted-foreground text-sm">
                  {domesticHelpRoleLabel(data.role)}
                </Text>
                <View className="flex-row items-center gap-1 mt-0.5">
                  <Ionicons name="call-outline" size={12} color={palette['muted-foreground']} />
                  <Text className="text-muted-foreground text-sm">{data.phone}</Text>
                </View>
                <View className="flex-row items-center mt-1 gap-1">
                  <Ionicons
                    name={data.gateAccess ? 'checkmark-circle' : 'close-circle'}
                    size={12}
                    color={data.gateAccess ? '#22C55E' : palette['muted-foreground']}
                  />
                  <Text className="text-muted-foreground text-xs">
                    {data.gateAccess ? 'Gate access enabled' : 'No gate access'}
                  </Text>
                </View>
              </View>
            </View>

            <AttendanceCalendar attendance={attendanceByDate(data.attendance)} />

            {/* Salary */}
            <View className="bg-background border border-border rounded-2xl px-4 py-4 mb-4">
              <Text className="text-foreground text-base font-bold mb-2">Salary</Text>
              {data.lastPayment ? (
                <Text className="text-muted-foreground text-sm">
                  Last paid ₹{data.lastPayment.amount} on{' '}
                  {new Date(data.lastPayment.date).toLocaleDateString()}
                </Text>
              ) : (
                <Text className="text-muted-foreground text-sm">No payment recorded</Text>
              )}
              {!showSalary ? (
                <TouchableOpacity
                  onPress={() => setShowSalary(true)}
                  className="bg-primary-500 rounded-xl py-3 mt-3 items-center"
                  style={{ minHeight: 48 }}
                  accessibilityRole="button"
                  accessibilityLabel="Log salary payment"
                >
                  <Text className="text-white font-semibold">Log Payment</Text>
                </TouchableOpacity>
              ) : (
                <View className="mt-3">
                  <Text className="text-muted-foreground text-xs font-semibold mb-2 uppercase">
                    Amount paid (₹)
                  </Text>
                  <TextInput
                    value={salaryAmount}
                    onChangeText={setSalaryAmount}
                    placeholder="e.g. 5000"
                    placeholderTextColor={palette['muted-foreground']}
                    keyboardType="numeric"
                    className="bg-muted rounded-xl px-4 py-3 text-foreground text-base mb-3"
                    style={{ minHeight: 52 }}
                  />
                  <View className="flex-row gap-2">
                    <TouchableOpacity
                      onPress={() => {
                        setShowSalary(false);
                        setSalaryAmount('');
                      }}
                      className="flex-1 bg-muted rounded-xl py-3 items-center"
                      style={{ minHeight: 48 }}
                    >
                      <Text className="text-muted-foreground font-medium">Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => {
                        const n = parseInt(salaryAmount, 10);
                        if (Number.isNaN(n) || n <= 0) {
                          Alert.alert('Required', 'Enter a valid amount.');
                          return;
                        }
                        salaryMutation.mutate(n);
                      }}
                      disabled={salaryMutation.isPending}
                      className="flex-1 bg-primary-500 rounded-xl py-3 items-center"
                      style={{ minHeight: 48 }}
                    >
                      {salaryMutation.isPending ? (
                        <ActivityIndicator color="#fff" />
                      ) : (
                        <Text className="text-white font-semibold">Save</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>

            {/* Actions */}
            {/* Attendance is marked from the list screen; the detail screen had an
                "Attendance" button pointing at a route that never existed. */}
            <View className="flex-row gap-3">
              <TouchableOpacity
                onPress={() =>
                  Alert.alert('Remove', 'Remove this helper?', [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Remove', style: 'destructive', onPress: () => remove() },
                  ])
                }
                disabled={removing}
                className="flex-1 bg-tone-danger border border-tone-danger-border rounded-xl py-4 items-center flex-row justify-center gap-2"
                style={{ minHeight: 56 }}
              >
                <Ionicons name="trash-outline" size={18} color={tones.danger.ink} />
                <Text className="text-tone-danger-ink font-semibold">Remove</Text>
              </TouchableOpacity>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
