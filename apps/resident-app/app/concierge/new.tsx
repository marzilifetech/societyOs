import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View, TouchableOpacity, TextInput, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { DateField } from '../../src/components/common/DateField';
import { useTheme } from '../../src/hooks/useTheme';
import { api } from '../../src/lib/api';

/**
 * `value` goes on the wire (the `ConciergeRequestType` enum), `label` is shown.
 *
 * This screen used to POST `{ service, description, scheduledAt }` — none of
 * which the API declares. With the global ValidationPipe running
 * `forbidNonWhitelisted`, the request was rejected outright and no `type` was
 * ever sent.
 */
const SERVICE_TYPES: { value: string; label: string }[] = [
  { value: 'TAXI', label: 'Car Booking' },
  { value: 'TAXI', label: 'Airport Transfer' },
  { value: 'OTHER', label: 'Errand' },
  { value: 'OTHER', label: 'Restaurant Booking' },
  { value: 'COURIER', label: 'Delivery Collection' },
  { value: 'OTHER', label: 'Other' },
];

export default function NewConciergeScreen() {
  const t = useTheme();
  const qc = useQueryClient();
  const [service, setService] = useState('');
  const [description, setDescription] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');

  const mutation = useMutation({
    mutationFn: (body: object) => api.post('/concierge', body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['concierge-requests'] });
      Alert.alert('Request Submitted', 'Our concierge team will be in touch shortly.', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    },
    onError: (err: Error) => {
      Alert.alert('Error', err.message ?? 'Could not submit request. Please try again.');
    },
  });

  const handleSubmit = () => {
    if (!service) {
      Alert.alert('Required', 'Please select a service type.');
      return;
    }
    if (!description.trim()) {
      Alert.alert('Required', 'Please describe your request.');
      return;
    }
    const picked = SERVICE_TYPES.find((s) => s.label === service);
    mutation.mutate({
      type: picked?.value ?? 'OTHER',
      // Keep the human service name in the description so the desk knows
      // "Airport Transfer" and not just "TAXI".
      description: `${service}: ${description.trim()}`,
      ...(scheduledAt.trim() ? { preferredTime: scheduledAt.trim() } : {}),
    });
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="px-6 pt-4 pb-2 flex-row items-center">
        <TouchableOpacity
          onPress={() => router.back()}
          className="min-h-[52px] justify-center mr-3"
        >
          <Ionicons name="chevron-back" size={24} color={palette.foreground} />
        </TouchableOpacity>
        <Text className="text-2xl font-bold text-foreground flex-1">New Request</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 48 }}
      >
        <Text className="text-muted-foreground text-xs font-semibold mb-2.5">SERVICE TYPE *</Text>
        <View className="flex-row flex-wrap gap-2.5 mb-6">
          {SERVICE_TYPES.map((s) => (
            <TouchableOpacity
              key={s.label}
              onPress={() => setService(s.label)}
              className={`rounded-xl px-3.5 py-2.5 min-h-[52px] justify-center border ${service === s.label ? 'bg-primary-500 border-primary-500' : 'bg-muted border-border'}`}
            >
              <Text
                className={`font-semibold text-sm ${service === s.label ? 'text-white' : 'text-foreground'}`}
              >
                {s.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text className="text-muted-foreground text-xs font-semibold mb-2">DESCRIPTION *</Text>
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder="Describe what you need…"
          placeholderTextColor={palette['muted-foreground']}
          multiline
          numberOfLines={4}
          className="bg-muted rounded-2xl border border-border text-foreground text-base p-4 min-h-[120px] mb-6"
          style={{ textAlignVertical: 'top' }}
        />

        <View className="mb-8">
          <DateField
            label="Preferred Date & Time"
            value={scheduledAt}
            onChange={setScheduledAt}
            mode="datetime"
            minimumDate={new Date()}
          />
        </View>

        <TouchableOpacity
          onPress={handleSubmit}
          disabled={mutation.isPending}
          className="bg-primary-500 rounded-2xl py-4 items-center min-h-[56px] justify-center"
        >
          <Text className="text-white text-base font-bold">
            {mutation.isPending ? 'Submitting…' : 'Submit Request'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}
