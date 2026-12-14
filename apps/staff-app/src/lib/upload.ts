// Photo upload helpers — presigned-URL flow + image compression.
import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';

import { useSettingsStore } from '../store/settings.store';
// SDK 54: getInfoAsync lives in the legacy API surface.

export type CompressOpts = {
  maxWidth?: number;
  quality?: number;
};

export async function compressImage(uri: string, opts: CompressOpts = {}): Promise<string> {
  const { maxWidth = 1200, quality = 0.8 } = opts;
  try {
    const result = await ImageManipulator.manipulateAsync(uri, [{ resize: { width: maxWidth } }], {
      compress: quality,
      format: ImageManipulator.SaveFormat.JPEG,
    });
    return result.uri;
  } catch (e) {
    console.warn('[upload] compress failed', e);
    return uri;
  }
}

/**
 * The media service's ceilings (its presigned POST enforces them with an S3
 * content-length-range, so anything over fails as "Upload failed (400)").
 * Decimal megabytes: the conservative reading of "1 MB" / "5 MB".
 */
export const MAX_IMAGE_BYTES = 1_000_000;
export const MAX_DOCUMENT_BYTES = 5_000_000;

/** Size on disk, or null when it can't be read. */
export async function fileSize(uri: string): Promise<number | null> {
  try {
    const info = await FileSystem.getInfoAsync(uri);
    return info.exists && typeof info.size === 'number' ? info.size : null;
  } catch {
    return null;
  }
}

/**
 * Settings → Data saver (BRD 4.8 "low data mode for photo compression"): task
 * photos aim at a quarter of the normal size. A 1024 px JPEG still shows a
 * leak or a finished repair clearly; on 2G it is seconds instead of minutes.
 */
export const DATA_SAVER_IMAGE_BYTES = 250_000;

const SHRINK_STEPS: CompressOpts[] = [
  { maxWidth: 1600, quality: 0.7 },
  { maxWidth: 1280, quality: 0.6 },
  { maxWidth: 1024, quality: 0.5 },
];

const DATA_SAVER_STEPS: CompressOpts[] = [
  { maxWidth: 1024, quality: 0.5 },
  { maxWidth: 800, quality: 0.45 },
  { maxWidth: 640, quality: 0.4 },
];

/**
 * JPEG-compress, stepping size and quality down until the file is under
 * `maxBytes`. Resolves with the last attempt and its size (null if unknown);
 * the caller decides what to do if even that is too big.
 *
 * With no `maxBytes`, the limit follows Data saver. A caller that names its
 * own limit (a document scan, which must stay legible) is never shrunk harder.
 */
export async function compressImageUnder(
  uri: string,
  maxBytes?: number,
): Promise<{ uri: string; size: number | null }> {
  const saving = maxBytes === undefined && useSettingsStore.getState().dataSaver;
  const limit = maxBytes ?? (saving ? DATA_SAVER_IMAGE_BYTES : MAX_IMAGE_BYTES);
  let out = { uri, size: null as number | null };
  for (const step of saving ? DATA_SAVER_STEPS : SHRINK_STEPS) {
    // Always from the original: re-compressing a compressed JPEG compounds the loss.
    const compressed = await compressImage(uri, step);
    out = { uri: compressed, size: await fileSize(compressed) };
    if (out.size !== null && out.size <= limit) break;
  }
  return out;
}

export async function uploadToPresigned(
  url: string,
  fileUri: string,
  contentType = 'image/jpeg',
): Promise<void> {
  // Use fetch directly so we PUT the binary; presigned URL handles auth.
  // RN fetch supports {uri} as Blob source.
  const blob = await (await fetch(fileUri)).blob();
  const res = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': contentType },
    body: blob as any,
  });
  if (!res.ok) {
    throw new Error(`Upload failed: ${res.status}`);
  }
}
