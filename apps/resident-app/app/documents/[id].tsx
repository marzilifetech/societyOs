import { Ionicons } from '@expo/vector-icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  ScrollView,
  View,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  TextInput,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { api } from '../../src/lib/api';

type DocRequest = {
  id: string;
  type: string;
  status: 'PENDING' | 'PROCESSING' | 'READY' | 'COMPLETED' | 'REJECTED' | string;
  requestedAt: string;
  completedAt?: string;
  notes?: string;
  /** The file the office attached, when it attached one. */
  url?: string | null;
  /** Why the office rejected it. */
  adminNotes?: string | null;
  rating?: number;
  ratingComment?: string;
};

const STATUS_META: Record<string, { bg: string; text: string; label: string }> = {
  PENDING: { bg: 'bg-tone-progress', text: 'text-tone-progress-ink', label: 'Pending' },
  PROCESSING: { bg: 'bg-primary-50', text: 'text-primary-500', label: 'Processing' },
  READY: { bg: 'bg-tone-success', text: 'text-tone-success-ink', label: 'Ready' },
  COMPLETED: { bg: 'bg-tone-success', text: 'text-tone-success-ink', label: 'Completed' },
  REJECTED: { bg: 'bg-tone-danger', text: 'text-tone-danger-ink', label: 'Rejected' },
  // The only completed status the backend writes (approve()).
  DELIVERED: { bg: 'bg-tone-success', text: 'text-tone-success-ink', label: 'Delivered' },
};

export default function DocumentRequestDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [showRating, setShowRating] = useState(false);

  const { data, isLoading, isError } = useQuery<DocRequest>({
    queryKey: ['document-request', id],
    queryFn: () => api.get<DocRequest>(`/document-requests/${id}`),
    enabled: !!id,
  });

  const rateMutation = useMutation({
    mutationFn: () =>
      api.post(`/document-requests/${id}/rating`, { rating, comment: comment.trim() || undefined }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['document-request', id] });
      qc.invalidateQueries({ queryKey: ['document-requests'] });
      setShowRating(false);
      Alert.alert('Thank you!', 'Your feedback has been submitted.');
    },
    onError: (err: Error) => Alert.alert('Error', err.message ?? 'Could not submit rating.'),
  });

  const downloadFile = async () => {
    try {
      const r = await api.get<{ url: string }>(`/document-requests/${id}/download`);
      if (r?.url) await Linking.openURL(r.url);
    } catch (e: any) {
      Alert.alert('Download failed', e?.message ?? 'Could not download file.');
    }
  };

  if (isLoading) {
    return (
      <SafeAreaView className="flex-1 bg-background items-center justify-center">
        <ActivityIndicator size="large" color={palette['primary-ink']} />
      </SafeAreaView>
    );
  }
  if (isError || !data) {
    return (
      <SafeAreaView className="flex-1 bg-background items-center justify-center">
        <Text className="text-muted-foreground">Request not found</Text>
      </SafeAreaView>
    );
  }

  const meta = STATUS_META[data.status] ?? {
    bg: 'bg-muted',
    text: 'text-muted-foreground',
    label: data.status,
  };
  // Download needs a file: the office's file is optional, and without one
  // the download route refuses.
  const canDownload = Boolean(data.url);
  // Rating is accepted for DELIVERED only (the backend's rate()).
  const canRate = data.status === 'DELIVERED';
  const hasRated = data.rating != null && data.rating > 0;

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
        <Text className="text-2xl font-bold text-foreground flex-1">Document Request</Text>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 48, paddingTop: 8 }}
      >
        <View className="bg-background border border-border rounded-2xl p-5 mb-5">
          <View className="flex-row items-start justify-between mb-3">
            <Text className="text-foreground text-lg font-semibold flex-1">{data.type}</Text>
            <View className={`rounded-full px-2.5 py-1 ${meta.bg}`}>
              <Text className={`text-xs font-bold ${meta.text}`}>{meta.label}</Text>
            </View>
          </View>
          <Text className="text-muted-foreground text-sm">
            Requested:{' '}
            {new Date(data.requestedAt).toLocaleString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
          </Text>
          {data.completedAt && (
            <Text className="text-muted-foreground text-sm mt-1">
              Completed:{' '}
              {new Date(data.completedAt).toLocaleString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </Text>
          )}
          {data.notes && (
            <View className="mt-3 pt-3 border-t border-border">
              <Text className="text-muted-foreground text-xs mb-1">Notes</Text>
              <Text className="text-foreground text-sm">{data.notes}</Text>
            </View>
          )}
          {data.status === 'REJECTED' && data.adminNotes ? (
            <View className="mt-3 pt-3 border-t border-border">
              <Text className="text-muted-foreground text-xs mb-1">Reason from the office</Text>
              <Text className="text-foreground text-sm">{data.adminNotes}</Text>
            </View>
          ) : null}
        </View>

        {canDownload && (
          <TouchableOpacity
            onPress={downloadFile}
            className="bg-primary-50 border border-primary-100 rounded-2xl py-4 items-center mb-5 flex-row justify-center gap-2"
            style={{ minHeight: 56 }}
            accessibilityRole="button"
            accessibilityLabel="Download document"
          >
            <Ionicons name="download-outline" size={18} color={palette['primary-ink']} />
            <Text className="text-primary-500 font-semibold">Download Document</Text>
          </TouchableOpacity>
        )}

        {canRate && hasRated && (
          <View className="bg-tone-success border border-tone-success-border rounded-2xl p-4 mb-5">
            <Text className="text-foreground text-sm mb-1">Your rating</Text>
            <Text className="text-2xl">
              {'★'.repeat(data.rating ?? 0)}
              {'☆'.repeat(5 - (data.rating ?? 0))}
            </Text>
            {data.ratingComment ? (
              <Text className="text-muted-foreground text-sm italic mt-2">
                {data.ratingComment}
              </Text>
            ) : null}
          </View>
        )}

        {canRate && !hasRated && (
          <View className="mb-5">
            {!showRating ? (
              <TouchableOpacity
                onPress={() => setShowRating(true)}
                className="bg-primary-500 rounded-2xl py-4 items-center"
                style={{ minHeight: 56 }}
                accessibilityRole="button"
                accessibilityLabel="Rate this request"
              >
                <Text className="text-white font-semibold">Rate this Request</Text>
              </TouchableOpacity>
            ) : (
              <View className="bg-background rounded-2xl p-5 border border-border">
                <Text className="font-semibold text-foreground mb-3">How was it?</Text>
                <View className="flex-row gap-3 mb-4">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <TouchableOpacity
                      key={star}
                      onPress={() => setRating(star)}
                      accessibilityRole="button"
                      accessibilityLabel={`Rate ${star} stars`}
                    >
                      <Text className={`text-3xl ${star <= rating ? 'opacity-100' : 'opacity-30'}`}>
                        ★
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TextInput
                  className="bg-card border border-border rounded-xl px-4 py-3 text-foreground mb-4"
                  value={comment}
                  onChangeText={setComment}
                  placeholder="Add a comment (optional)"
                  placeholderTextColor={palette['muted-foreground']}
                />
                <TouchableOpacity
                  className={`rounded-2xl py-4 items-center ${rating > 0 ? 'bg-primary-500' : 'bg-border'}`}
                  onPress={() => rateMutation.mutate()}
                  disabled={rating === 0 || rateMutation.isPending}
                  style={{ minHeight: 56 }}
                  accessibilityRole="button"
                  accessibilityLabel="Submit rating"
                >
                  {rateMutation.isPending ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text
                      className={`font-semibold ${rating > 0 ? 'text-white' : 'text-muted-foreground'}`}
                    >
                      Submit Rating
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
