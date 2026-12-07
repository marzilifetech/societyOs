import { useMutation, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Button,
  ChipGroup,
  Screen,
  ScreenHeader,
  Text,
  TextField,
  useToast,
} from '@marzi/ui-native';

import { unwrapApiEnvelope } from '@societyos/api-client';

import { CategoryPicker } from '../../src/components/requests/CategoryGrid';
import { DRAFT_RESTORED_HINT, useDraft } from '../../src/hooks/useDraft';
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
  const toast = useToast();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ category?: string }>();
  const [category, setCategory] = useState<HelpCategory | undefined>(() =>
    findHelpCategory(params.category),
  );
  const draft = useDraft('help-request');
  const description = draft.text;
  const [preferredTime, setPreferredTime] = useState<string | null>(null);

  const send = useMutation<object, Error, RequestBody>({
    mutationFn: (body) => api.post<object>('/concierge', body),
    onSuccess: (raw) => {
      void qc.invalidateQueries({ queryKey: ['concierge-requests'] });
      draft.clear();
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
      <CategoryPicker options={HELP_CATEGORIES} value={category?.value} onChange={setCategory} />

      <TextField
        label="Details (optional)"
        value={description}
        onChangeText={draft.setText}
        hint={draft.restored ? DRAFT_RESTORED_HINT : undefined}
        placeholder="Anything the staff member should know"
        multiline
        maxLength={2000}
      />
      {draft.restored && description ? (
        <Button tone="ghost" icon="close" onPress={draft.discard}>
          Clear and start again
        </Button>
      ) : null}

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
  stack: { gap: 8 },
  centerText: { textAlign: 'center' },
});
