import { uploadViaMedia } from '../../lib/photo-upload';

/** One document photo, from picking to a stored key. */
export type UploadState = {
  /** The picked photo, kept through a failed upload so a retry needs no re-pick. */
  localUri: string;
  mime: string;
  /** Set only once the upload has succeeded. */
  key: string;
  uploading: boolean;
  /** Why the last attempt failed, until the next one. */
  error: string | null;
};

export const NO_UPLOAD: UploadState = {
  localUri: '',
  mime: '',
  key: '',
  uploading: false,
  error: null,
};

export const AADHAAR = /^\d{12}$/;
export const PAN = /^[A-Z]{5}\d{4}[A-Z]$/;

/**
 * KYC documents are private: uploaded through the Marzi media service with
 * no public URL, so the stored value is the key the admin review reads.
 */
export async function uploadKycDocument(uri: string, contentType: string): Promise<string> {
  const { publicUrl, s3Key } = await uploadViaMedia(uri, { contentType, visibility: 'private' });
  return publicUrl ?? s3Key;
}

/** An upload error in words a resident can act on. */
export function describeUploadError(err: unknown): string {
  if (typeof err !== 'object' || err === null) return 'Upload failed. Please try again.';
  const e = err as { message?: string; name?: string; status?: number };
  const msg = e.message ?? '';
  if (
    e.name === 'TypeError' ||
    msg.includes('Network request failed') ||
    msg.includes('Could not reach the server') ||
    msg.includes('connection')
  ) {
    return 'Couldn’t reach the server. Check your internet and try again.';
  }
  const status = e.status ?? msg.match(/Upload failed \((\d+)\)/)?.[1];
  if (status) {
    const n = Number(status);
    if (n === 413) return 'That file is too large. Try a smaller photo.';
    if (n >= 400 && n < 500) return 'The file was not accepted. Try a different photo.';
    if (n >= 500) return 'Storage is not available just now. Try again in a moment.';
  }
  return msg || 'Upload failed. Please try again.';
}

/** "123412341234" → "XXXX-XXXX-1234": the last four, for a number at rest. */
export function maskAadhaar(digits: string): string {
  if (digits.length <= 4) return digits;
  const masked = digits.slice(0, -4).replace(/\d/g, 'X') + digits.slice(-4);
  return (masked.match(/.{1,4}/g) ?? []).join('-');
}
