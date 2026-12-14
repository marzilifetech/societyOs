import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  Banner,
  BottomSheet,
  Button,
  ChipGroup,
  Text,
  TextField,
  useToast,
} from '@marzi/ui-native';

import { useRefreshTask } from '../../hooks/useTask';
import { api } from '../../lib/api';

/** Why a task goes back to the office (BRD §4.2). */
const REASONS = ['Not my area', 'Need materials', 'Resident not available', 'Other'] as const;
type Reason = (typeof REASONS)[number];

/** The server keeps 300 characters; the label and ": " take the rest. */
const MAX_DETAIL = 250;
/** "Other" says nothing on its own; a few words the office can act on. */
const MIN_OTHER = 5;

const errorText = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

/** "Need materials: Need a washer", or the guard's own words for Other. */
function reasonText(reason: Reason, detail: string): string {
  if (reason === 'Other') return detail;
  return detail ? `${reason}: ${detail}` : reason;
}

/**
 * "Can't do this": send an assigned task back to the office with a reason.
 * The server takes this staff member off it (POST /service-requests/:id/reject);
 * with nobody left, it returns to the admin's queue.
 */
export function DeclineTaskSheet({
  taskId,
  visible,
  onClose,
}: {
  taskId: string;
  visible: boolean;
  onClose: () => void;
}) {
  const toast = useToast();
  const refreshTask = useRefreshTask(taskId);
  const [reason, setReason] = useState<Reason | null>(null);
  const [detail, setDetail] = useState('');

  const text = detail.trim();
  const ready = reason !== null && (reason !== 'Other' || text.length >= MIN_OTHER);

  const decline = useMutation({
    mutationFn: () =>
      api.post(`/service-requests/${encodeURIComponent(taskId)}/reject`, {
        reason: reasonText(reason!, text),
      }),
    onSuccess: () => {
      // Off this staff member's list; the task itself is now someone else's.
      refreshTask();
      toast.show({ message: 'Sent back to the office', tone: 'success' });
      onClose();
      router.back();
    },
  });

  return (
    <BottomSheet
      visible={visible}
      title="Why can't you do it?"
      onClose={onClose}
      testID="decline-sheet"
    >
      <View style={styles.gap}>
        <Text variant="body" tone="muted">
          The office will give it to someone else.
        </Text>
        <ChipGroup<Reason>
          accessibilityLabel="Reason"
          options={REASONS.map((r) => ({ value: r, label: r }))}
          value={reason ? [reason] : []}
          onChange={(picked) => {
            if (picked[0]) setReason(picked[0]);
          }}
        />
        <TextField
          label={
            reason === 'Other'
              ? 'Tell the office why'
              : 'Anything the office should know (optional)'
          }
          value={detail}
          onChangeText={setDetail}
          placeholder={reason === 'Other' ? 'A few words' : 'e.g. which part is needed'}
          multiline
          lines={2}
          maxLength={MAX_DETAIL}
        />
        {decline.isError ? (
          <Banner
            tone="danger"
            title="Not sent"
            body={errorText(decline.error, 'Please try again.')}
          />
        ) : null}
        <Button
          size="lg"
          fullWidth
          icon="return-down-back"
          disabled={!ready || decline.isPending}
          loading={decline.isPending}
          onPress={() => decline.mutate()}
        >
          Send to the office
        </Button>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 12 },
});
