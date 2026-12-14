import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

import { Text, TextField, useToast } from '@marzi/ui-native';

import { TaskActionFrame } from '../../src/components/task/TaskActionFrame';
import { api } from '../../src/lib/api';

/** The server takes 5–300 characters (EarlyReasonDto). */
const MIN_LENGTH = 5;
const MAX_LENGTH = 300;

/**
 * Why the staff member left before their shift ended, for their supervisor.
 * The server marked the check-out early; this adds the reason
 * (POST /staff/check-out/early-reason), as Late arrival does for check-in.
 */
export default function EarlyReasonScreen() {
  const toast = useToast();
  const [reason, setReason] = useState('');

  const submit = useMutation({
    mutationFn: () => api.post('/staff/check-out/early-reason', { reason: reason.trim() }),
    onSuccess: () => {
      toast.show({ message: 'Your reason has been sent to your supervisor.', tone: 'success' });
      router.back();
    },
  });

  const ready = reason.trim().length >= MIN_LENGTH;
  const failure = submit.error;

  return (
    <TaskActionFrame
      testID="staff-early-reason"
      title="Leaving early"
      action={{
        label: 'Send reason',
        icon: 'send',
        onPress: () => submit.mutate(),
        disabled: !ready || submit.isPending,
        loading: submit.isPending,
      }}
      error={
        failure
          ? {
              title: 'Couldn’t send',
              body:
                failure instanceof Error && failure.message ? failure.message : 'Please try again.',
            }
          : null
      }
      hint={ready ? null : 'Write a few words: at least 5 letters.'}
    >
      <Text variant="body" tone="muted">
        Tell your supervisor why you left before your shift ended.
      </Text>
      <TextField
        label="Reason for leaving early"
        value={reason}
        onChangeText={setReason}
        maxLength={MAX_LENGTH}
        placeholder="e.g. Called home, family emergency"
        multiline
        lines={4}
      />
    </TaskActionFrame>
  );
}
