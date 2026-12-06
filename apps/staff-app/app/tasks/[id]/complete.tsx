import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams, Stack } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { radiusRoles } from '@marzi/tokens/native';
import { Button, Card, Text, TextField, useDesignSystem } from '@marzi/ui-native';

import { swallow } from '@societyos/mobile-core';

import { QueryScreen } from '../../../src/components/QueryScreen';
import { PhotoPicker } from '../../../src/components/task/PhotoPicker';
import { StepHeading, TaskActionFrame } from '../../../src/components/task/TaskActionFrame';
import { TaskSummaryCard } from '../../../src/components/task/TaskSummaryCard';
import { usePhotoAttachments } from '../../../src/hooks/usePhotoAttachments';
import { useRefreshTask, useTask } from '../../../src/hooks/useTask';
import { api } from '../../../src/lib/api';
import { useTimerStore } from '../../../src/store/timer.store';

const MAX_PHOTOS = 5;

/** Complete work: at least one after photo is required (BRD 4.5 proof of work). */
export default function CompleteWorkScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useTask(id);
  const refresh = useRefreshTask(id);
  const stopTimer = useTimerStore((s) => s.stop);
  const after = usePhotoAttachments({
    draftKey: `task:${id}:after`,
    max: MAX_PHOTOS,
    filenamePrefix: `task-${id}-after`,
  });
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // `busy` disables the button only after a re-render; a fast double tap got
  // in before it and submitted twice.
  const submitting = useRef(false);
  const release = () => {
    submitting.current = false;
    setBusy(false);
  };
  const [done, setDone] = useState(false);

  const handleComplete = async () => {
    if (submitting.current || after.photos.length === 0) return;
    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      // Already-uploaded photos are skipped on a retry (see usePhotoAttachments).
      const photoUrls = await after.uploadAll();
      await api.patch(`/service-requests/${encodeURIComponent(id)}/complete`, {
        photoUrls,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      stopTimer(id);
      await after.clearDraft();
      refresh();
      void swallow(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
      setDone(true);
    } catch (e: unknown) {
      setError(e instanceof Error && e.message ? e.message : 'Please try again.');
    } finally {
      release();
    }
  };

  if (done) return <CompletedScreen />;

  const ready = after.photos.length > 0;

  return (
    <QueryScreen query={query} title="Complete work">
      {(task) => {
        const started = task.status === 'IN_PROGRESS';
        let hint: string | null = null;
        if (!started) hint = 'Start the task before completing it.';
        else if (!ready) hint = 'Take at least one after photo first.';
        return (
          <TaskActionFrame
            testID="staff-task-complete"
            title="Complete work"
            action={{
              label: 'Mark complete',
              icon: 'checkmark-done',
              onPress: () => void handleComplete(),
              disabled: busy || !ready || !started,
              loading: busy,
            }}
            error={error ? { title: 'Couldn’t complete', body: error } : null}
            hint={hint}
          >
            <TaskSummaryCard task={task} />

            <Card padding="lg">
              <StepHeading
                title="After photos"
                detail={`${after.photos.length} of ${MAX_PHOTOS}`}
              />
              <Text variant="body" tone="muted" style={styles.lead}>
                Required. Show the finished work.
              </Text>
              <PhotoPicker attachments={after} label="Tap to take an after photo" disabled={busy} />
            </Card>

            <Card padding="lg">
              <TextField
                label="Work notes (optional)"
                value={notes}
                onChangeText={setNotes}
                placeholder="Describe what was done…"
                maxLength={1000}
                multiline
                lines={4}
              />
            </Card>
          </TaskActionFrame>
        );
      }}
    </QueryScreen>
  );
}

function CompletedScreen() {
  const ds = useDesignSystem();
  const tone = ds.tones.success;
  return (
    <SafeAreaView
      testID="staff-task-completed"
      style={[styles.fill, styles.centred, { backgroundColor: ds.colors.background }]}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <View style={[styles.centred, styles.done, { padding: ds.sizes.screenPadding }]}>
        <View style={[styles.circle, styles.centred, { backgroundColor: tone.surface }]}>
          <Ionicons name="checkmark-circle" size={48} color={tone.ink} />
        </View>
        <Text variant="title1" accessibilityRole="header" style={styles.centredText}>
          Work completed
        </Text>
        <Text variant="body" tone="muted" style={styles.centredText}>
          Waiting for the resident to confirm. You’ll be told once they do.
        </Text>
        <View style={styles.full}>
          <Button size="lg" fullWidth onPress={() => router.back()}>
            Back to tasks
          </Button>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  full: { alignSelf: 'stretch', marginTop: 16 },
  centred: { alignItems: 'center', justifyContent: 'center' },
  centredText: { textAlign: 'center' },
  lead: { marginBottom: 12 },
  done: { gap: 12 },
  circle: { width: 80, height: 80, borderRadius: radiusRoles.pill, marginBottom: 8 },
});
