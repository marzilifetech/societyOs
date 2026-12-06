import { Ionicons } from '@expo/vector-icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState, useEffect } from 'react';
import {
  ScrollView,
  View,
  TextInput,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { ErrorCard } from '../../src/components/ErrorCard';
import { api } from '../../src/lib/api';
import { useAuthStore } from '../../src/store/auth.store';

type Profile = {
  user?: { name?: string; email?: string; phone?: string };
};

export default function EditProfileScreen() {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');

  const { data, isLoading, isError, refetch } = useQuery<Profile>({
    queryKey: ['resident-profile'],
    queryFn: () => api.get<Profile>('/residents/me'),
  });

  useEffect(() => {
    if (data?.user) {
      setName(data.user.name ?? '');
      setEmail(data.user.email ?? '');
    }
  }, [data]);

  const mutation = useMutation({
    mutationFn: () =>
      api.patch('/residents/me', {
        name: name.trim(),
        email: email.trim() || undefined,
      }),
    onSuccess: async () => {
      qc.invalidateQueries({ queryKey: ['resident-profile'] });
      // Keep the signed-in copy in step: Home's first frame and Settings'
      // fallback read it, and kept the old name until the next sign-in.
      await useAuthStore.getState().updateUser({ name: name.trim() });
      Alert.alert('Saved', 'Your profile has been updated.', [
        { text: 'OK', onPress: () => router.back() },
      ]);
    },
    onError: (err: Error) => Alert.alert('Error', err.message ?? 'Could not save profile.'),
  });

  const isValid = name.trim().length >= 2;

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="px-6 pt-4 pb-2 flex-row items-center">
        <TouchableOpacity
          onPress={() => router.back()}
          className="p-2 -ml-2 mr-2"
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={24} color={palette.foreground} />
        </TouchableOpacity>
        <Text className="text-2xl font-bold text-foreground flex-1">Edit Profile</Text>
      </View>

      {isLoading ? (
        <ActivityIndicator color={palette['primary-ink']} size="large" style={{ marginTop: 64 }} />
      ) : isError && !data ? (
        // Don't offer an empty form to save over the real profile.
        <ErrorCard
          message="Your profile couldn't be loaded. Please try again."
          onRetry={() => refetch()}
        />
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 48, paddingTop: 8 }}
        >
          <Text className="text-muted-foreground text-xs font-semibold mb-2 uppercase tracking-wide">
            Full Name *
          </Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Your name"
            placeholderTextColor={palette['muted-foreground']}
            textContentType="name"
            autoComplete="name"
            autoCapitalize="words"
            className="bg-muted border border-border rounded-xl px-4 text-base text-foreground mb-5"
            style={{ minHeight: 52, paddingVertical: 14 }}
          />

          <Text className="text-muted-foreground text-xs font-semibold mb-2 uppercase tracking-wide">
            Email (optional)
          </Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            placeholderTextColor={palette['muted-foreground']}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            // textContentType + autoComplete prevent iOS/Android from
            // autofilling the user's phone here.
            textContentType="emailAddress"
            autoComplete="email"
            className="bg-muted border border-border rounded-xl px-4 text-base text-foreground mb-5"
            style={{ minHeight: 52, paddingVertical: 14 }}
          />

          {data?.user?.phone && (
            <View className="bg-background border border-border rounded-xl px-4 py-3 mb-5">
              <Text className="text-muted-foreground text-xs">Phone</Text>
              <Text className="text-foreground text-base">{data.user.phone}</Text>
              <Text className="text-muted-foreground text-xs mt-0.5">
                Contact admin to change your phone
              </Text>
            </View>
          )}

          <TouchableOpacity
            onPress={() => mutation.mutate()}
            disabled={!isValid || mutation.isPending}
            className={`rounded-2xl py-4 items-center mt-2 ${isValid ? 'bg-primary-500' : 'bg-border'}`}
            style={{ minHeight: 56 }}
            accessibilityRole="button"
            accessibilityLabel="Save profile changes"
          >
            {mutation.isPending ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text className={`font-semibold ${isValid ? 'text-white' : 'text-muted-foreground'}`}>
                Save Changes
              </Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
