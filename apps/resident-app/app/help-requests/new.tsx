import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import {
  Button,
  ChipGroup,
  Screen,
  ScreenHeader,
  Tappable,
  Text,
  TextField,
  useDesignSystem,
  useToast,
} from '@marzi/ui-native';

import { unwrapApiEnvelope } from '@societyos/api-client';

import { api } from '../../src/lib/api';
import { HELP_CATEGORIES, findHelpCategory, type HelpCategory } from '../../src/utils/concierge';

const PREFERRED_TIMES = [
  'As soon as possible',
  'Within 30 mins',
  'Within 1 hour',
  'Within 2 hours',
  'Today',
  'Tomorrow',
].map((t) => ({ value: t, label: t }));

type RequestBody = { type: string; description: string; preferredTime?: string };

const back = () => (router.canGoBack() ? router.back() : router.replace('/help-requests'));

/**
 * Concierge → Request help. One column: what you need (preselected when you
 * came from a category on the hub, and still changeable), details and a time
 * if you like, then Send. Success opens the request's tracker.
 */
export default function NewHelpRequestScreen() {
  const ds = useDesignSystem();
  const toast = useToast();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ category?: string }>();
  const [category, setCategory] = useState<HelpCategory | undefined>(() =>
    findHelpCategory(params.category),
  );
  const [description, setDescription] = useState('');
  const [preferredTime, setPreferredTime] = useState<string | null>(null);

  const send = useMutation<object, Error, RequestBody>({
    mutationFn: (body) => api.post<object>('/concierge', body),
    onSuccess: (raw) => {
      void qc.invalidateQueries({ queryKey: ['concierge-requests'] });
      const id = raw ? unwrapApiEnvelope<{ id?: string }>(raw)?.id : undefined;
      toast.show({
        tone: 'success',
        message: 'Request sent. The desk will assign someone to help.',
      });
      router.replace(id ? `/help-requests/${id}` : '/help-requests');
    },
    onError: (err) =>
      toast.show({
        tone: 'danger',
        message: `Not sent. ${err.message || 'Please try again.'}`,
      }),
  });

  const submit = () => {
    if (!category || send.isPending) return;
    send.mutate({
      type: category.value,
      // A blank description still tells the desk what the request is for.
      description: description.trim() || category.label,
      ...(preferredTime ? { preferredTime } : {}),
    });
  };

  const footer = (
    <View style={styles.stack}>
      {category ? null : (
        <Text variant="caption" tone="muted" style={styles.centerText}>
          Choose what you need help with.
        </Text>
      )}
      <Button
        size="lg"
        fullWidth
        loading={send.isPending}
        disabled={!category || send.isPending}
        onPress={submit}
      >
        Send request
      </Button>
    </View>
  );

  return (
    <Screen
      header={<ScreenHeader variant="compact" title="Request help" onBack={back} />}
      footer={footer}
    >
      <Text variant="title3">What do you need help with?</Text>
      <View accessibilityRole="radiogroup" style={styles.grid}>
        {HELP_CATEGORIES.map((c) => {
          const selected = category?.value === c.value;
          return (
            <Tappable
              key={c.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              accessibilityLabel={`${c.label}. ${c.subtitle}.`}
              onPress={() => setCategory(c)}
              style={[
                styles.tile,
                {
                  padding: ds.sizes.cardPadding,
                  backgroundColor: selected ? ds.colors['band-subtle'] : ds.colors.card,
                  borderColor: selected ? ds.colors.ring : ds.colors['card-border'],
                },
                selected ? styles.tileSelected : null,
              ]}
            >
              <Ionicons
                name={c.icon}
                size={28}
                color={selected ? ds.colors['primary-ink'] : ds.colors['muted-foreground']}
              />
              <Text variant="bodyStrong" style={styles.centerText}>
                {c.label}
              </Text>
              <Text variant="caption" tone="muted" style={styles.centerText}>
                {c.subtitle}
              </Text>
            </Tappable>
          );
        })}
      </View>

      <TextField
        label="Details (optional)"
        value={description}
        onChangeText={setDescription}
        placeholder="Anything the staff member should know"
        multiline
        maxLength={2000}
      />

      <View style={styles.stack}>
        <Text variant="label">When would you like it? (optional)</Text>
        <ChipGroup<string>
          accessibilityLabel="Preferred time"
          options={PREFERRED_TIMES}
          value={preferredTime ? [preferredTime] : []}
          onChange={(next) => setPreferredTime(next[0] ?? null)}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  tile: {
    width: '48%',
    alignItems: 'center',
    gap: 6,
    borderRadius: radiusRoles.card,
    borderWidth: 1,
  },
  tileSelected: { borderWidth: 2 },
  stack: { gap: 8 },
  centerText: { textAlign: 'center' },
});
