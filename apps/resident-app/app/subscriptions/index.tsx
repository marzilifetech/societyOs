import { Ionicons } from '@expo/vector-icons';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View, TouchableOpacity, TextInput, Alert, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { palette, tones } from '@marzi/tokens/native';
import { Text } from '@marzi/ui-native';

import { api } from '../../src/lib/api';

/** Words for the codes; the chosen values and the request keep the codes. */
const TYPE_LABELS: Record<string, string> = { NEWSPAPER: 'Newspaper', MILK: 'Milk' };
const FREQUENCY_LABELS: Record<string, string> = {
  DAILY: 'Daily',
  WEEKLY: 'Weekly',
  MONTHLY: 'Monthly',
};

type IoniconName = keyof typeof Ionicons.glyphMap;

type Subscription = {
  id: string;
  type: string;
  provider: string;
  quantity: number;
  frequency: string;
  status: string;
  startDate: string;
};

const TYPE_ICONS: Record<string, IoniconName> = {
  NEWSPAPER: 'newspaper',
  MILK: 'cafe',
};

const STATUS_META: Record<string, { bgClass: string; textClass: string; label: string }> = {
  ACTIVE: { bgClass: 'bg-tone-success', textClass: 'text-tone-success-ink', label: 'Active' },
  PAUSED: { bgClass: 'bg-tone-progress', textClass: 'text-tone-progress-ink', label: 'Paused' },
  CANCELLED: { bgClass: 'bg-tone-danger', textClass: 'text-tone-danger-ink', label: 'Cancelled' },
};

export default function SubscriptionsScreen() {
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [type, setType] = useState<'NEWSPAPER' | 'MILK'>('NEWSPAPER');
  const [provider, setProvider] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [frequency, setFrequency] = useState('DAILY');

  const { data, isLoading, isError, refetch } = useQuery<Subscription[]>({
    queryKey: ['subscriptions'],
    queryFn: () => api.get<Subscription[]>('/subscriptions'),
  });

  const addMutation = useMutation({
    mutationFn: (body: object) => api.post('/subscriptions', body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['subscriptions'] });
      setShowForm(false);
      setProvider('');
      setQuantity('1');
    },
    onError: () => Alert.alert('Error', 'Could not add subscription.'),
  });

  const actionMutation = useMutation({
    // The API takes PATCH for pause/cancel but POST for resume.
    mutationFn: ({ id, action }: { id: string; action: string }) =>
      action === 'resume'
        ? api.post(`/subscriptions/${id}/resume`, {})
        : api.patch(`/subscriptions/${id}/${action}`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['subscriptions'] }),
    onError: () => Alert.alert('Error', 'Action failed. Please try again.'),
  });

  const handleRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const handleAdd = () => {
    if (!provider.trim()) {
      Alert.alert('Required', 'Please enter a provider name.');
      return;
    }
    addMutation.mutate({
      type,
      provider: provider.trim(),
      quantity: parseInt(quantity, 10) || 1,
      frequency,
    });
  };

  const active = data?.filter((s: any) => s.status !== 'CANCELLED') ?? [];
  const cancelled = data?.filter((s: any) => s.status === 'CANCELLED') ?? [];

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="px-6 pt-4 pb-2 flex-row items-center">
        <TouchableOpacity
          onPress={() => router.back()}
          className="w-10 h-10 items-center justify-center mr-2"
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={24} color={palette.foreground} />
        </TouchableOpacity>
        <View className="flex-1">
          <Text className="text-2xl font-bold text-foreground">Subscriptions</Text>
          <Text className="text-sm text-muted-foreground mt-0.5">Newspaper & milk deliveries</Text>
        </View>
        <TouchableOpacity
          onPress={() => setShowForm(!showForm)}
          className="bg-primary-500 rounded-xl px-3.5 h-11 flex-row items-center justify-center gap-1"
        >
          <Ionicons name={showForm ? 'close' : 'add'} size={18} color="#FFFFFF" />
          <Text className="text-white font-bold text-sm">{showForm ? 'Close' : 'Add'}</Text>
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
        {showForm && (
          <View className="bg-primary-50 border border-primary-100 rounded-3xl p-4 mb-5">
            <Text className="text-foreground text-lg font-bold mb-3.5">Add Subscription</Text>

            <Text className="text-muted-foreground text-xs font-semibold mb-2 tracking-wide">
              TYPE
            </Text>
            <View className="flex-row gap-2.5 mb-4">
              {(['NEWSPAPER', 'MILK'] as const).map((tt) => (
                <TouchableOpacity
                  key={tt}
                  onPress={() => setType(tt)}
                  className={`flex-1 rounded-xl py-3 items-center justify-center min-h-[60px] border ${type === tt ? 'bg-primary-500 border-primary-500' : 'bg-card border-border'}`}
                >
                  <Ionicons
                    name={TYPE_ICONS[tt]}
                    size={22}
                    color={type === tt ? '#FFFFFF' : palette['primary-ink']}
                  />
                  <Text
                    className={`text-xs font-semibold mt-1 ${type === tt ? 'text-white' : 'text-foreground'}`}
                  >
                    {TYPE_LABELS[tt] ?? tt}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text className="text-muted-foreground text-xs font-semibold mb-2 tracking-wide">
              PROVIDER
            </Text>
            <TextInput
              value={provider}
              onChangeText={setProvider}
              placeholder="e.g. Times of India, Mother Dairy"
              placeholderTextColor={palette['muted-foreground']}
              className="bg-muted rounded-2xl border border-border text-foreground text-[15px] p-3.5 min-h-[52px] mb-3.5"
            />

            <View className="flex-row gap-3 mb-3.5">
              <View className="flex-1">
                <Text className="text-muted-foreground text-xs font-semibold mb-2 tracking-wide">
                  QUANTITY
                </Text>
                <TextInput
                  value={quantity}
                  onChangeText={setQuantity}
                  keyboardType="number-pad"
                  placeholderTextColor={palette['muted-foreground']}
                  className="bg-muted rounded-2xl border border-border text-foreground text-[15px] p-3.5 min-h-[52px]"
                />
              </View>
              <View className="flex-1">
                <Text className="text-muted-foreground text-xs font-semibold mb-2 tracking-wide">
                  FREQUENCY
                </Text>
                <View className="flex-row gap-1.5">
                  {['DAILY', 'WEEKLY'].map((f) => (
                    <TouchableOpacity
                      key={f}
                      onPress={() => setFrequency(f)}
                      className={`flex-1 rounded-xl py-3 items-center justify-center min-h-[52px] border ${frequency === f ? 'bg-primary-500 border-primary-500' : 'bg-card border-border'}`}
                    >
                      <Text
                        className={`text-xs font-semibold ${frequency === f ? 'text-white' : 'text-foreground'}`}
                      >
                        {FREQUENCY_LABELS[f] ?? f}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </View>

            <TouchableOpacity
              onPress={handleAdd}
              disabled={addMutation.isPending}
              className="bg-primary-500 rounded-2xl py-4 items-center"
            >
              <Text className="text-white text-base font-bold">
                {addMutation.isPending ? 'Adding…' : 'Add Subscription'}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {isLoading &&
          [1, 2].map((i: any) => <View key={i} className="bg-background rounded-3xl h-24 mb-3" />)}

        {isError && (
          <View className="bg-background border border-border rounded-3xl p-6 items-center">
            <View className="w-16 h-16 rounded-2xl bg-primary-50 items-center justify-center mb-4">
              <Ionicons name="alert-circle" size={32} color={palette['primary-ink']} />
            </View>
            <Text className="text-muted-foreground text-base mb-3">
              Could not load subscriptions
            </Text>
            <TouchableOpacity
              onPress={() => refetch()}
              className="bg-primary-500 rounded-2xl px-6 py-3"
            >
              <Text className="text-white font-semibold">Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {!isLoading && !isError && data?.length === 0 && !showForm && (
          <View className="bg-background border border-border rounded-3xl p-8 items-center mt-5">
            <View className="w-16 h-16 rounded-2xl bg-primary-50 items-center justify-center mb-4">
              <Ionicons name="repeat" size={32} color={palette['primary-ink']} />
            </View>
            <Text className="text-foreground text-lg font-semibold">No subscriptions</Text>
            <Text className="text-muted-foreground text-sm text-center mt-2">
              Tap + Add to set up newspaper or milk delivery
            </Text>
          </View>
        )}

        {active.length > 0 && (
          <>
            <Text className="text-muted-foreground text-xs font-semibold mb-2.5 mt-2 tracking-wide">
              ACTIVE
            </Text>
            {active.map((sub: any) => (
              <SubCard
                key={sub.id}
                sub={sub}
                onAction={(action: any) => actionMutation.mutate({ id: sub.id, action })}
              />
            ))}
          </>
        )}

        {cancelled.length > 0 && (
          <>
            <Text className="text-muted-foreground text-xs font-semibold mb-2.5 mt-4 tracking-wide">
              CANCELLED
            </Text>
            {cancelled.map((sub: any) => (
              <SubCard key={sub.id} sub={sub} />
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function SubCard({ sub, onAction }: { sub: Subscription; onAction?: (action: string) => void }) {
  const meta = STATUS_META[sub.status] ?? STATUS_META.ACTIVE;
  const icon: IoniconName = TYPE_ICONS[sub.type] ?? 'cube';
  return (
    <View className="bg-background border border-border rounded-3xl p-4 mb-2.5">
      <View className="flex-row items-center mb-2.5">
        <View className="w-12 h-12 rounded-xl bg-primary-50 items-center justify-center mr-3">
          <Ionicons name={icon} size={22} color={palette['primary-ink']} />
        </View>
        <View className="flex-1">
          <Text className="text-foreground text-base font-bold">{sub.provider}</Text>
          <Text className="text-muted-foreground text-[13px] mt-0.5">
            {TYPE_LABELS[sub.type] ?? sub.type} · Qty {sub.quantity} ·{' '}
            {FREQUENCY_LABELS[sub.frequency] ?? sub.frequency}
          </Text>
        </View>
        <View className={`rounded-full px-2.5 py-1 ${meta.bgClass}`}>
          <Text className={`text-[11px] font-bold ${meta.textClass}`}>{meta.label}</Text>
        </View>
      </View>
      {onAction && sub.status !== 'CANCELLED' && (
        <View className="flex-row gap-2">
          {sub.status === 'ACTIVE' && (
            <TouchableOpacity
              onPress={() => onAction('pause')}
              className="flex-1 rounded-xl py-2.5 items-center justify-center min-h-[44px] border border-tone-progress-border bg-tone-progress flex-row gap-1.5"
            >
              <Ionicons name="pause" size={14} color={tones.progress.ink} />
              <Text className="text-tone-progress-ink font-semibold text-[13px]">Pause</Text>
            </TouchableOpacity>
          )}
          {sub.status === 'PAUSED' && (
            <TouchableOpacity
              onPress={() => onAction('resume')}
              className="flex-1 rounded-xl py-2.5 items-center justify-center min-h-[44px] border border-tone-success-border bg-tone-success flex-row gap-1.5"
            >
              <Ionicons name="play" size={14} color={tones.success.ink} />
              <Text className="text-tone-success-ink font-semibold text-[13px]">Resume</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={() => onAction('cancel')}
            className="flex-1 rounded-xl py-2.5 items-center justify-center min-h-[44px] border border-tone-danger-border bg-tone-danger flex-row gap-1.5"
          >
            <Ionicons name="close" size={14} color={tones.danger.ink} />
            <Text className="text-tone-danger-ink font-semibold text-[13px]">Cancel</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}
