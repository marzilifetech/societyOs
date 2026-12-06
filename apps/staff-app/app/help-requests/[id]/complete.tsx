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
  HELP_REQUESTS_KEY,
  fetchHelpRequest,
  helpRequestKey,
  helpTypeLabel,
} from '../../../src/lib/help-requests';

/** Finish a help request with a proof photo and notes; the resident is notified to rate it. */
export default function HelpRequestCompleteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const toast = useToast();
  const query = useQuery({
    queryKey: helpRequestKey(id),
    queryFn: () => fetchHelpRequest(id),
    enabled: !!id,
  });
  const proof = usePhotoAttachments({
    draftKey: `help:${id}:done`,
    max: 1,
    filenamePrefix: `help-${id}`,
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

  const handleComplete = async () => {
    if (submitting.current || proof.photos.length === 0) return;
    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      const [photoUrl] = await proof.uploadAll();
      await api.post(`/staff/help-requests/${encodeURIComponent(id)}/complete`, {
        photoUrl,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      await proof.clearDraft();
      void swallow(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
      void qc.invalidateQueries({ queryKey: HELP_REQUESTS_KEY });
      void qc.invalidateQueries({ queryKey: helpRequestKey(id) });
      toast.show({
        message: 'Done. The resident has been told and can rate your help.',
        tone: 'success',
      });
      router.back();
    } catch (e: unknown) {
      setError(e instanceof Error && e.message ? e.message : 'Please try again.');
    } finally {
      release();
    }
  };

  return (
    <QueryScreen query={query} title="Complete help request">
      {(r) => {
        const flat = flatLabel(r.resident?.flat);
        const ready = proof.photos.length > 0;
        return (
          <TaskActionFrame
            testID="staff-help-complete"
            title="Complete help request"
            action={{
              label: 'Mark complete',
              icon: 'checkmark-done',
              onPress: () => void handleComplete(),
              disabled: busy || !ready,
              loading: busy,
            }}
            error={error ? { title: 'Couldn’t complete', body: error } : null}
            hint={ready ? null : 'Take a photo showing the job is done.'}
          >
            <Card padding="lg">
              <View style={styles.gap}>
                <Text variant="overline" tone="muted">
                  {helpTypeLabel(r.type)}
                </Text>
                <Text variant="bodyStrong">
                  {r.resident?.user?.name ?? 'Resident'}
                  {flat ? ` · Flat ${flat}` : ''}
                </Text>
                <Text variant="body">{r.description}</Text>
              </View>
            </Card>

            <Card padding="lg">
              <StepHeading title="Completion photo" detail="Required" />
              <PhotoPicker attachments={proof} label="Tap to take a photo" disabled={busy} />
            </Card>

            <Card padding="lg">
              <TextField
                label="Notes (optional)"
                value={notes}
                onChangeText={setNotes}
                placeholder="What was done…"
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
