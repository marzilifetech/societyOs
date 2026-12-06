import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';

import { Text, TextField, useToast } from '@marzi/ui-native';

import { TaskActionFrame } from '../../src/components/task/TaskActionFrame';
import { api } from '../../src/lib/api';

const MIN_LENGTH = 5;

/**
 * Why the guard was late today, for their supervisor.
 *
 * The voice-note option is gone: it called an audio API that does not exist in
 * expo-audio (so it never recorded), the media service accepts no audio, and
 * the server discarded the recording anyway. A typed reason always worked.
 */
export default function LateReasonScreen() {
  const toast = useToast();
  const [reason, setReason] = useState('');

  const submit = useMutation({
    mutationFn: () => api.post('/staff/check-in/late-reason', { reason: reason.trim() }),
    onSuccess: () => {
      toast.show({ message: 'Your reason has been sent to your supervisor.', tone: 'success' });
      router.back();
    },
  });

  const ready = reason.trim().length >= MIN_LENGTH;
  const failure = submit.error;

  return (
    <TaskActionFrame
      testID="staff-late-reason"
      title="Late arrival"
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
        Tell your supervisor why you were late today.
      </Text>
      <TextField
        label="Reason for being late"
        value={reason}
        onChangeText={setReason}
        maxLength={500}
        placeholder="e.g. Heavy traffic on the main road"
        multiline
        lines={4}
      />
    </TaskActionFrame>
  );
}
