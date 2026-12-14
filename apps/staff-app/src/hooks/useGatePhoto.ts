import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';

import { ensurePermission } from '../lib/permissions';
import { uploadViaMedia } from '../lib/photo-upload';
import { compressImage } from '../lib/upload';

const errorText = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

export type GatePhoto = {
  /** The local file, shown while it uploads. */
  uri: string | null;
  /** Set once the upload succeeded: what the form sends. */
  uploadedUrl: string | null;
  busy: boolean;
  error: { title: string; body: string } | null;
  take: () => Promise<void>;
};

/**
 * One photo from the camera (never the gallery: it must be taken at the gate),
 * shrunk to 1024px and uploaded through /media. A failure is kept as `error`
 * for the form to show beside the photo — a modal at the gate has to be
 * dismissed before the guard can try again.
 */
export function useGatePhoto({
  blockedMessage,
  filenamePrefix,
}: {
  /** Why the camera is needed, for when it was refused for good. */
  blockedMessage: string;
  filenamePrefix: string;
}): GatePhoto {
  const [uri, setUri] = useState<string | null>(null);
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<GatePhoto['error']>(null);

  const take = async () => {
    if (busy) return;
    setError(null);
    // ensurePermission takes the guard to settings when only settings can fix
    // it; re-requesting a blocked camera shows nothing at all on Android 13+.
    const perm = await ensurePermission('camera', { blockedMessage });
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
      setError({ title: 'Camera unavailable', body: errorText(err, 'Please try again.') });
      return;
    }
    if (!shot) return;
    // A full-resolution photo was ~3 MB over mobile data while someone waited
    // at the gate; 1024px is plenty to recognise a face or a label.
    const small = await compressImage(shot, { maxWidth: 1024, quality: 0.7 });
    setUri(small);
    setUploadedUrl(null);
    setBusy(true);
    try {
      const uploaded = await uploadViaMedia(small, {
        contentType: 'image/jpeg',
        visibility: 'public',
        filename: `${filenamePrefix}-${Date.now()}.jpg`,
      });
      if (!uploaded.publicUrl) throw new Error('Upload did not return a URL');
      setUploadedUrl(uploaded.publicUrl);
    } catch (err: unknown) {
      setError({ title: 'Photo upload failed', body: errorText(err, 'Take the photo again.') });
      setUri(null);
    } finally {
      setBusy(false);
    }
  };

  return { uri, uploadedUrl, busy, error, take };
}
