import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';

import { Banner, Card, TextField, useToast } from '@marzi/ui-native';

import { swallow } from '@societyos/mobile-core';

import { QueryScreen } from '../../../src/components/QueryScreen';
import { PhotoPicker } from '../../../src/components/task/PhotoPicker';
import { StepHeading, TaskActionFrame } from '../../../src/components/task/TaskActionFrame';
import { TaskSummaryCard } from '../../../src/components/task/TaskSummaryCard';
import { usePhotoAttachments } from '../../../src/hooks/usePhotoAttachments';
import { useRefreshTask, useTask } from '../../../src/hooks/useTask';
import { api } from '../../../src/lib/api';

/** Respond to a resident's dispute; goes to the admin with optional evidence photos. */
export default function DisputeResponseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useTask(id);
  const refresh = useRefreshTask(id);
  const toast = useToast();
  const evidence = usePhotoAttachments({
    draftKey: `task:${id}:dispute`,
    max: 5,
    filenamePrefix: `task-${id}-dispute`,
  });
  const [response, setResponse] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // `busy` disables the button only after a re-render; a fast double tap got
  // in before it and submitted twice.
  const submitting = useRef(false);
  const release = () => {
    submitting.current = false;
    setBusy(false);
  };

  const handleSubmit = async () => {
    if (submitting.current || !response.trim()) return;
    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      const photoUrls = await evidence.uploadAll();
      await api.post(`/service-requests/${encodeURIComponent(id)}/dispute-response`, {
        response: response.trim(),
        photoUrls,
      });
      await evidence.clearDraft();
      refresh();
      void swallow(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
      toast.show({ message: 'Your response has been sent to the admin.', tone: 'success' });
      router.back();
    } catch (e: unknown) {
      setError(e instanceof Error && e.message ? e.message : 'Please try again.');
    } finally {
      release();
    }
  };

  return (
    <QueryScreen query={query} title="Dispute response">
      {(task) => (
        <TaskActionFrame
          testID="staff-task-dispute"
          title="Dispute response"
          action={{
            label: 'Send to admin',
            icon: 'send',
            onPress: () => void handleSubmit(),
            disabled: busy || !response.trim(),
            loading: busy,
          }}
          error={error ? { title: 'Couldn’t send', body: error } : null}
          hint={response.trim() ? null : 'Write your response first.'}
        >
          <Banner
            tone="danger"
            title="Resident’s dispute"
            body={task.disputeReason ?? 'No reason given.'}
          />

          <TaskSummaryCard task={task} showCall={false} />

          <Card padding="lg">
            <TextField
              label="Your response"
              value={response}
              onChangeText={setResponse}
              placeholder="Explain what was done and answer the dispute…"
              maxLength={1000}
              multiline
              lines={5}
            />
          </Card>

          <Card padding="lg">
            <StepHeading title="Evidence photos" detail="Optional" />
            <PhotoPicker attachments={evidence} label="Tap to add a photo" disabled={busy} />
          </Card>
        </TaskActionFrame>
      )}
    </QueryScreen>
  );
}
