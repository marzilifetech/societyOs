import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Image, ScrollView, StyleSheet } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { Card, Text, useToast } from '@marzi/ui-native';

import { swallow } from '@societyos/mobile-core';

import { QueryScreen } from '../../../src/components/QueryScreen';
import { PhotoPicker } from '../../../src/components/task/PhotoPicker';
import { StepHeading, TaskActionFrame } from '../../../src/components/task/TaskActionFrame';
import { TaskSummaryCard } from '../../../src/components/task/TaskSummaryCard';
import { usePhotoAttachments } from '../../../src/hooks/usePhotoAttachments';
import { useRefreshTask, useTask } from '../../../src/hooks/useTask';
import { api } from '../../../src/lib/api';
import { useTimerStore } from '../../../src/store/timer.store';

/** Start work: a before photo is required (BRD 4.5 proof of work). */
export default function StartWorkScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useTask(id);
  const refresh = useRefreshTask(id);
  const toast = useToast();
  const startTimer = useTimerStore((s) => s.start);
  const before = usePhotoAttachments({
    draftKey: `task:${id}:before`,
    max: 3,
    filenamePrefix: `task-${id}-before`,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // `busy` only disables the button after a re-render; a fast double tap got
  // in before it and started the work (and posted every proof) twice.
  const submitting = useRef(false);
  const release = () => {
    submitting.current = false;
    setBusy(false);
  };
  /** Proofs the server already has, so a retry after a partial failure skips them. */
  const postedProofs = useRef(new Set<string>());

  const handleStart = async (status: string) => {
    if (submitting.current || before.photos.length === 0) return;
    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      const keys = await before.uploadAll();
      for (const photoUrl of keys) {
        if (postedProofs.current.has(photoUrl)) continue;
        // One at a time, so a retry after a partial failure skips the ones posted.
        // eslint-disable-next-line no-await-in-loop
        await api.post(`/service-requests/${encodeURIComponent(id)}/proof`, { photoUrl });
        postedProofs.current.add(photoUrl);
      }
      // A retry after a partial failure may find the task already started.
      if (status !== 'IN_PROGRESS') {
        await api.patch(`/service-requests/${encodeURIComponent(id)}/status`, {
          status: 'IN_PROGRESS',
        });
      }
      startTimer(id);
      await before.clearDraft();
      refresh();
      void swallow(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
      toast.show({ message: 'Work started. The before photo is saved.', tone: 'success' });
      router.back();
    } catch (e: unknown) {
      setError(e instanceof Error && e.message ? e.message : 'Please try again.');
    } finally {
      release();
    }
  };

  return (
    <QueryScreen query={query} title="Start work">
      {(task) => (
        <TaskActionFrame
          testID="staff-task-start"
          title="Start work"
          action={{
            label: 'Start work',
            icon: 'play',
            onPress: () => void handleStart(task.status),
            disabled: busy || before.photos.length === 0,
            loading: busy,
          }}
          error={error ? { title: 'Couldn’t start', body: error } : null}
          hint={before.photos.length === 0 ? 'Take a before photo first.' : null}
        >
          <TaskSummaryCard task={task} />

          <Card padding="lg">
            <StepHeading title="Before photo" detail="Required" />
            <Text variant="body" tone="muted" style={styles.lead}>
              Show the problem before you start.
            </Text>
            <PhotoPicker attachments={before} label="Tap to take a before photo" disabled={busy} />
          </Card>

          {task.photos?.length ? (
            <Card padding="lg">
              <StepHeading title="Photos on this task" />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.row}
              >
                {task.photos.map((p, i) => (
                  <Image
                    key={p.id}
                    source={{ uri: p.url }}
                    style={styles.thumb}
                    resizeMode="cover"
                    accessibilityLabel={`Photo ${i + 1} on this task`}
                  />
                ))}
              </ScrollView>
            </Card>
          ) : null}
        </TaskActionFrame>
      )}
    </QueryScreen>
  );
}

const styles = StyleSheet.create({
  lead: { marginBottom: 12 },
  row: { gap: 8 },
  thumb: { width: 120, height: 90, borderRadius: radiusRoles.control },
});
