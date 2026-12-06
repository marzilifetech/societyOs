import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card, Text, TextField, useToast } from '@marzi/ui-native';

import { flatLabel } from '@societyos/api-client';
import { swallow } from '@societyos/mobile-core';

import { QueryScreen } from '../../../src/components/QueryScreen';
import { PhotoPicker } from '../../../src/components/task/PhotoPicker';
import { StepHeading, TaskActionFrame } from '../../../src/components/task/TaskActionFrame';
import { usePhotoAttachments } from '../../../src/hooks/usePhotoAttachments';
import { api } from '../../../src/lib/api';
import {
  HOUSEKEEPING_KEY,
  fetchHousekeepingJob,
  housekeepingTypeLabel,
} from '../../../src/lib/housekeeping';

/** Finish a housekeeping job with before and after photos. */
export default function HousekeepingCompleteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const toast = useToast();
  const query = useQuery({
    queryKey: ['housekeeping', id],
    queryFn: () => fetchHousekeepingJob(id),
    enabled: !!id,
  });
  const before = usePhotoAttachments({
    draftKey: `hk:${id}:before`,
    max: 1,
    filenamePrefix: `hk-${id}-before`,
  });
  const after = usePhotoAttachments({
    draftKey: `hk:${id}:after`,
    max: 1,
    filenamePrefix: `hk-${id}-after`,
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
  const hasBefore = before.photos.length > 0;
  const hasAfter = after.photos.length > 0;
  const ready = hasBefore && hasAfter;

  let hint: string | null = null;
  if (!hasBefore && !hasAfter) hint = 'Take a before and an after photo first.';
  else if (!hasBefore) hint = 'Take the before photo first.';
  else if (!hasAfter) hint = 'Take the after photo first.';

  const handleComplete = async () => {
    if (submitting.current || !ready) return;
    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      const [[beforePhotoUrl], [afterPhotoUrl]] = await Promise.all([
        before.uploadAll(),
        after.uploadAll(),
      ]);
      await api.patch(`/housekeeping/${encodeURIComponent(id)}/status`, {
        status: 'COMPLETED',
        beforePhotoUrl,
        afterPhotoUrl,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      await Promise.all([before.clearDraft(), after.clearDraft()]);
      void swallow(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
      void qc.invalidateQueries({ queryKey: HOUSEKEEPING_KEY });
      toast.show({ message: 'Housekeeping job completed', tone: 'success' });
      router.back();
    } catch (e: unknown) {
      setError(e instanceof Error && e.message ? e.message : 'Please try again.');
    } finally {
      release();
    }
  };

  return (
    <QueryScreen query={query} title="Complete housekeeping">
      {(job) => {
        const flat = flatLabel(job.resident?.flat);
        return (
          <TaskActionFrame
            testID="staff-housekeeping-complete"
            title="Complete housekeeping"
            action={{
              label: 'Mark complete',
              icon: 'checkmark-done',
              onPress: () => void handleComplete(),
              disabled: busy || !ready,
              loading: busy,
            }}
            error={error ? { title: 'Couldn’t complete', body: error } : null}
            hint={hint}
          >
            <Card padding="lg">
              <View style={styles.gap}>
                <Text variant="overline" tone="muted">
                  {housekeepingTypeLabel(job.type)}
                </Text>
                <Text variant="bodyStrong">
                  {job.resident?.user?.name ?? 'Resident'}
                  {flat ? ` · Flat ${flat}` : ''}
                </Text>
                {job.notes ? <Text variant="body">{job.notes}</Text> : null}
              </View>
            </Card>
            <Card padding="lg">
              <StepHeading title="Before" detail="Required" />
              <PhotoPicker
                attachments={before}
                label="Tap to take a before photo"
                disabled={busy}
              />
            </Card>
            <Card padding="lg">
              <StepHeading title="After" detail="Required" />
              <PhotoPicker attachments={after} label="Tap to take an after photo" disabled={busy} />
            </Card>
            <Card padding="lg">
              <TextField
                label="Notes (optional)"
                value={notes}
                onChangeText={setNotes}
                placeholder="Anything the resident should know…"
                maxLength={1000}
                multiline
                lines={3}
              />
            </Card>
          </TaskActionFrame>
        );
      }}
    </QueryScreen>
  );
}

const styles = StyleSheet.create({
  gap: { gap: 6 },
});
