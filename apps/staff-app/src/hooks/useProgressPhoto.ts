import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';

import { useToast } from '@marzi/ui-native';

import { useRefreshTask } from './useTask';
import { api } from '../lib/api';
import { ensurePermission } from '../lib/permissions';
import { uploadMediaAndGetKey } from '../lib/photo-upload';
import { compressImageUnder } from '../lib/upload';

const errorText = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

/**
 * A photo of the work while it is under way (BRD §4.5 "during"): one camera
 * shot, uploaded through /media, attached to the task as phase DURING with
 * the time it was taken (POST /service-requests/:id/photos). Its place is
 * not sent — that needs location permission and a Play data-safety change.
 */
export function useProgressPhoto(taskId: string) {
  const toast = useToast();
  const refreshTask = useRefreshTask(taskId);
  const [busy, setBusy] = useState(false);

  const add = async () => {
    if (busy) return;
    const perm = await ensurePermission('camera', {
      blockedMessage: 'The camera is needed to add a progress photo to this task.',
    });
    if (!perm.granted) return;
    let shot: string | undefined;
    try {
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.7,
        allowsEditing: false,
        exif: false,
      });
      shot = result.canceled ? undefined : result.assets?.[0]?.uri;
    } catch (err: unknown) {
      toast.show({
        message: `Camera unavailable. ${errorText(err, 'Please try again.')}`,
        tone: 'danger',
      });
      return;
    }
    if (!shot) return;
    const takenAt = new Date().toISOString();
    setBusy(true);
    try {
      const { uri } = await compressImageUnder(shot);
      const key = await uploadMediaAndGetKey(uri, {
        filename: `task-${taskId}-during-${Date.now()}.jpg`,
      });
      await api.post(`/service-requests/${encodeURIComponent(taskId)}/photos`, {
        key,
        phase: 'DURING',
        takenAt,
      });
      refreshTask();
      toast.show({ message: 'Progress photo added', tone: 'success' });
    } catch (err: unknown) {
      toast.show({
        message: `Photo not added. ${errorText(err, 'Please try again.')}`,
        tone: 'danger',
      });
    } finally {
      setBusy(false);
    }
  };

  return { busy, add };
}
