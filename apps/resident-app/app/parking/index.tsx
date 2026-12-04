import { Ionicons } from '@expo/vector-icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  ScrollView,
  View,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  TextInput,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { api } from '../../src/lib/api';

type ParkingSlot = {
  id: string;
  slotNumber: string;
  type: string;
  location?: string;
  isOccupied?: boolean;
};

type GuestParking = {
  id: string;
  vehiclePlate: string;
  visitorName?: string;
  notes?: string;
  createdAt: string;
  status?: string;
};

type GuestParkingForm = {
  vehiclePlate: string;
  visitorName: string;
  notes: string;
};

export default function ParkingScreen() {
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<GuestParkingForm>({
    vehiclePlate: '',
    visitorName: '',
    notes: '',
  });

  const {
    data: mySlots,
    isLoading,
    isError,
    refetch: refetchSlots,
  } = useQuery<ParkingSlot[]>({
    queryKey: ['parking-my'],
    queryFn: () => api.get<ParkingSlot[]>('/parking/my'),
  });

  const { data: guestHistory, refetch: refetchGuest } = useQuery<GuestParking[]>({
    queryKey: ['parking-guest-history'],
    queryFn: () => api.get<GuestParking[]>('/parking/guest-history').catch(() => []),
  });

  const mutation = useMutation<GuestParking, Error, GuestParkingForm>({
    mutationFn: (data: any) => api.post<GuestParking>('/parking/guest', data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['parking-guest-history'] });
      setForm({ vehiclePlate: '', visitorName: '', notes: '' });
      setShowForm(false);
      Alert.alert('Success', 'Guest parking requested successfully');
    },
    onError: (err: any) => Alert.alert('Error', err.message),
  });

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refetchSlots(), refetchGuest()]);
    setRefreshing(false);
  };

  const isFormValid = form.vehiclePlate.trim().length >= 2;

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="px-6 pt-4 pb-3 flex-row items-center gap-3">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2">
          <Ionicons name="chevron-back" size={24} color={palette.foreground} />
        </TouchableOpacity>
        <View className="flex-1">
          <Text className="text-2xl font-bold text-foreground">Parking</Text>
          <Text className="text-sm text-muted-foreground">Your slots and guest parking</Text>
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
        contentContainerStyle={{ paddingBottom: 32 }}
      >
        {/* My Parking Slots */}
        <Text className="px-6 text-xl font-semibold text-foreground mb-3">My Slots</Text>

        {isLoading ? (
          <View className="items-center py-10">
            <ActivityIndicator color={palette['primary-ink']} size="large" />
          </View>
        ) : isError ? (
          <View className="items-center py-10 px-8">
            <Text className="text-base text-muted-foreground mb-3">
              Failed to load parking slots
            </Text>
            <TouchableOpacity
              onPress={() => refetchSlots()}
              className="bg-primary-500 rounded-xl px-6 py-3"
            >
              <Text className="text-white font-semibold">Retry</Text>
            </TouchableOpacity>
          </View>
        ) : !mySlots?.length ? (
          <View className="mx-6 mb-6 rounded-2xl p-6 items-center bg-background border border-border">
            <View className="w-14 h-14 rounded-full bg-primary-50 items-center justify-center mb-3">
              <Ionicons name="car" size={28} color={palette['primary-ink']} />
            </View>
            <Text className="text-sm text-muted-foreground">No parking slots assigned</Text>
          </View>
        ) : (
          <View className="px-6 gap-3 mb-6">
            {mySlots.map((slot: any) => (
              <View key={slot.id} className="rounded-2xl p-5 bg-background border border-border">
                <View className="flex-row items-center justify-between mb-2">
                  <View className="flex-row items-center gap-3">
                    <View className="w-11 h-11 rounded-xl bg-primary-50 items-center justify-center">
                      <Ionicons name="car" size={22} color={palette['primary-ink']} />
                    </View>
                    <Text className="text-2xl font-bold text-primary-500">{slot.slotNumber}</Text>
                  </View>
                  {slot.isOccupied !== undefined && (
                    <View
                      className={`rounded-full px-2.5 py-1 ${slot.isOccupied ? 'bg-tone-danger' : 'bg-tone-success'}`}
                    >
                      <Text
                        className={`text-xs font-semibold ${slot.isOccupied ? 'text-tone-danger-ink' : 'text-tone-success-ink'}`}
                      >
                        {slot.isOccupied ? 'Occupied' : 'Available'}
                      </Text>
                    </View>
                  )}
                </View>
                <View className="flex-row gap-4">
                  {slot.type ? (
                    <Text className="text-sm text-muted-foreground">
                      Type: <Text className="text-foreground">{slot.type}</Text>
                    </Text>
                  ) : null}
                  {slot.location ? (
                    <Text className="text-sm text-muted-foreground">
                      Location: <Text className="text-foreground">{slot.location}</Text>
                    </Text>
                  ) : null}
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Guest Parking */}
        <View className="px-6 flex-row items-center justify-between mb-3">
          <Text className="text-xl font-semibold text-foreground">Guest Parking</Text>
          <TouchableOpacity
            onPress={() => setShowForm((v: any) => !v)}
            className={`rounded-xl px-4 py-2 ${showForm ? 'bg-primary-50 border border-primary-500' : 'bg-primary-500'}`}
          >
            <Text
              className={`font-semibold text-sm ${showForm ? 'text-primary-500' : 'text-white'}`}
            >
              {showForm ? 'Cancel' : '+ Request'}
            </Text>
          </TouchableOpacity>
        </View>

        {showForm && (
          <View className="mx-6 mb-5 rounded-2xl p-5 bg-background border border-border">
            <Text className="text-base font-semibold text-foreground mb-4">
              Request Guest Parking
            </Text>

            <Field
              label="Vehicle Plate *"
              value={form.vehiclePlate}
              onChange={(v: any) => setForm((f: any) => ({ ...f, vehiclePlate: v }))}
              placeholder="e.g. MH 01 AB 1234"
            />
            <Field
              label="Visitor Name"
              value={form.visitorName}
              onChange={(v: any) => setForm((f: any) => ({ ...f, visitorName: v }))}
              placeholder="e.g. Rajan Mehta"
            />
            <Field
              label="Notes"
              value={form.notes}
              onChange={(v: any) => setForm((f: any) => ({ ...f, notes: v }))}
              placeholder="Optional notes"
            />

            <TouchableOpacity
              className={`rounded-xl py-3.5 items-center mt-2 ${isFormValid ? 'bg-primary-500' : 'bg-border'}`}
              onPress={() => mutation.mutate(form)}
              disabled={!isFormValid || mutation.isPending}
            >
              {mutation.isPending ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text
                  className={`font-semibold ${isFormValid ? 'text-white' : 'text-muted-foreground'}`}
                >
                  Request Parking
                </Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        {/* Guest Parking History */}
        {guestHistory?.length ? (
          <View className="px-6 gap-3">
            <Text className="text-sm font-medium text-muted-foreground mb-1">
              Recent Guest Requests
            </Text>
            {guestHistory.map((entry: any) => (
              <View key={entry.id} className="rounded-2xl p-4 bg-background border border-border">
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center gap-2">
                    <Ionicons name="car" size={16} color={palette['primary-ink']} />
                    <Text className="font-semibold text-foreground">{entry.vehiclePlate}</Text>
                  </View>
                  {entry.status ? (
                    <View className="bg-tone-info rounded-full px-2.5 py-1">
                      <Text className="text-tone-info-ink text-xs font-medium">{entry.status}</Text>
                    </View>
                  ) : null}
                </View>
                {entry.visitorName ? (
                  <Text className="text-sm text-muted-foreground mt-1">{entry.visitorName}</Text>
                ) : null}
                <Text className="text-xs text-muted-foreground mt-1">
                  {new Date(entry.createdAt).toLocaleDateString()}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <View className="mb-4">
      <Text className="text-xs font-medium text-muted-foreground mb-1.5">{label}</Text>
      <TextInput
        className="bg-muted rounded-xl px-3.5 py-3 text-foreground"
        style={{ fontSize: 15 }}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={palette['muted-foreground']}
      />
    </View>
  );
}
