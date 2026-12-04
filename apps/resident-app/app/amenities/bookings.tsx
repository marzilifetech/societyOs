import { Ionicons } from '@expo/vector-icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View, TouchableOpacity, RefreshControl, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { SkeletonPlaceholder } from '../../src/components/common/SkeletonPlaceholder';
import { ErrorCard } from '../../src/components/ErrorCard';
import { api } from '../../src/lib/api';
import { localDateString } from '../../src/utils/date';

type AmenityBooking = {
  id: string;
  amenity: { name: string };
  date: string;
  startSlot: string;
  endSlot: string;
  status: string;
  totalPrice: number;
};

const STATUS_META: Record<string, { bgClass: string; textClass: string; label: string }> = {
  PENDING: { bgClass: 'bg-tone-progress', textClass: 'text-tone-progress-ink', label: 'Pending' },
  CONFIRMED: { bgClass: 'bg-tone-success', textClass: 'text-tone-success-ink', label: 'Confirmed' },
  CANCELLED: { bgClass: 'bg-tone-danger', textClass: 'text-tone-danger-ink', label: 'Cancelled' },
  COMPLETED: { bgClass: 'bg-muted', textClass: 'text-foreground', label: 'Completed' },
};

export default function AmenityBookingsScreen() {
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery<AmenityBooking[]>({
    queryKey: ['amenity-bookings-my'],
    queryFn: () => api.get<AmenityBooking[]>('/amenities/bookings/my'),
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/amenities/bookings/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['amenity-bookings-my'] }),
    onError: (err: Error) => Alert.alert('Error', err.message ?? 'Could not cancel booking.'),
  });

  const handleRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const confirmCancel = (id: string) => {
    if (cancelMutation.isPending) return;
    Alert.alert('Cancel booking?', 'Are you sure you want to cancel this booking?', [
      { text: 'No', style: 'cancel' },
      { text: 'Yes, Cancel', style: 'destructive', onPress: () => cancelMutation.mutate(id) },
    ]);
  };

  // `date` is a calendar date (YYYY-MM-DDT00:00Z); compare with today's local date.
  const today = localDateString();
  const upcoming = data?.filter((b: any) => b.date >= today && b.status !== 'CANCELLED') ?? [];
  const past = data?.filter((b: any) => b.date < today || b.status === 'CANCELLED') ?? [];

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="px-6 pt-4 pb-2 flex-row items-center">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2 mr-2">
          <Ionicons name="chevron-back" size={24} color={palette.foreground} />
        </TouchableOpacity>
        <Text className="flex-1 text-2xl font-bold text-foreground">My Bookings</Text>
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
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 48, paddingTop: 8 }}
      >
        {isLoading && (
          <SkeletonPlaceholder count={3} height={100} className="bg-muted" borderRadius={20} />
        )}

        {isError && (
          <ErrorCard
            message="Your bookings couldn't be loaded. Please try again — your reservations are safe."
            onRetry={() => refetch()}
          />
        )}

        {!isLoading && !isError && data?.length === 0 && (
          <View className="bg-background border border-border rounded-2xl p-8 items-center mt-10">
            <View className="w-16 h-16 rounded-full bg-primary-50 items-center justify-center mb-3">
              <Ionicons name="calendar" size={32} color={palette['primary-ink']} />
            </View>
            <Text className="text-lg font-semibold text-foreground">No bookings yet</Text>
            <Text className="text-sm text-muted-foreground text-center mt-1">
              Book an amenity to see your reservations here
            </Text>
          </View>
        )}

        {upcoming.length > 0 && (
          <>
            <Text className="text-xs font-semibold text-muted-foreground mb-2.5 mt-2">
              UPCOMING
            </Text>
            {upcoming.map((b: any) => (
              <BookingCard
                key={b.id}
                booking={b}
                onCancel={() => confirmCancel(b.id)}
                cancelling={cancelMutation.isPending && cancelMutation.variables === b.id}
                disabled={cancelMutation.isPending}
              />
            ))}
          </>
        )}

        {past.length > 0 && (
          <>
            <Text className="text-xs font-semibold text-muted-foreground mb-2.5 mt-4">PAST</Text>
            {past.map((b: any) => (
              <BookingCard key={b.id} booking={b} />
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function BookingCard({
  booking,
  onCancel,
  cancelling,
  disabled,
}: {
  booking: AmenityBooking;
  onCancel?: () => void;
  cancelling?: boolean;
  disabled?: boolean;
}) {
  const meta = STATUS_META[booking.status] ?? STATUS_META.PENDING;
  return (
    <View className="bg-background border border-border rounded-2xl p-4 mb-2.5">
      <View className="flex-row justify-between items-start">
        <View className="flex-row items-start flex-1">
          <View className="w-10 h-10 rounded-xl bg-primary-50 items-center justify-center mr-3">
            <Ionicons name="calendar" size={20} color={palette['primary-ink']} />
          </View>
          <View className="flex-1">
            <Text className="text-base font-bold text-foreground">{booking.amenity.name}</Text>
            <Text className="text-sm text-muted-foreground mt-1">
              {new Date(booking.date).toLocaleDateString('en-IN', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
              })}
            </Text>
            <Text className="text-sm text-muted-foreground mt-0.5">
              {booking.startSlot} – {booking.endSlot}
            </Text>
            {booking.totalPrice > 0 && (
              <Text className="text-sm text-primary-500 font-semibold mt-1">
                ₹{booking.totalPrice}
              </Text>
            )}
          </View>
        </View>
        <View className={`rounded-full px-2.5 py-1 ${meta.bgClass}`}>
          <Text className={`text-xs font-bold ${meta.textClass}`}>{meta.label}</Text>
        </View>
      </View>
      {onCancel && booking.status !== 'CANCELLED' && (
        <TouchableOpacity
          onPress={onCancel}
          disabled={disabled}
          className="mt-3 rounded-xl py-2.5 items-center border border-tone-danger-border bg-tone-danger"
        >
          <Text className="text-tone-danger-ink font-semibold text-sm">
            {cancelling ? 'Cancelling…' : 'Cancel Booking'}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
