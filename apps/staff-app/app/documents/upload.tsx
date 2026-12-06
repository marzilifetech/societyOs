import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { radiusRoles } from '@marzi/tokens/native';
import { ChipGroup, Tappable, Text, useDesignSystem, useToast } from '@marzi/ui-native';

import { StepHeading, TaskActionFrame } from '../../src/components/task/TaskActionFrame';
import { api } from '../../src/lib/api';
import { uploadViaMedia } from '../../src/lib/photo-upload';
import { compressImageUnder, MAX_DOCUMENT_BYTES, MAX_IMAGE_BYTES } from '../../src/lib/upload';

type DocType = 'AADHAAR' | 'PAN' | 'CONTRACT' | 'CERTIFICATION' | 'OTHER';

const TYPES: { value: DocType; label: string }[] = [
  { value: 'AADHAAR', label: 'Aadhaar' },
  { value: 'PAN', label: 'PAN' },
  { value: 'CONTRACT', label: 'Contract' },
  { value: 'CERTIFICATION', label: 'Certification' },
  { value: 'OTHER', label: 'Other' },
];

type Failure = { title: string; body: string };

const isPdfAsset = (f: DocumentPicker.DocumentPickerAsset) =>
  (f.mimeType ?? '').includes('pdf') || f.name.toLowerCase().endsWith('.pdf');

const messageOf = (e: unknown) =>
  e instanceof Error && e.message ? e.message : 'Please try again.';

export default function DocumentUploadScreen() {
  const ds = useDesignSystem();
  const qc = useQueryClient();
  const toast = useToast();
  const [type, setType] = useState<DocType>('AADHAAR');
  const [file, setFile] = useState<DocumentPicker.DocumentPickerAsset | null>(null);
  const [uploading, setUploading] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);

  const pickFile = async () => {
    setFailure(null);
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*'],
        copyToCacheDirectory: true,
      });
      const picked = !res.canceled ? res.assets?.[0] : undefined;
      if (!picked) return;
      // The media service refuses PDFs over 5 MB. Say so now, not after the
      // upload has run and failed.
      if (isPdfAsset(picked) && picked.size && picked.size > MAX_DOCUMENT_BYTES) {
        setFile(null);
        setFailure({
          title: 'This PDF is too large',
          body: 'Choose a PDF under 5 MB, or take a photo instead.',
        });
        return;
      }
      setFile(picked);
    } catch (e: unknown) {
      setFailure({ title: 'Couldn’t open your files', body: messageOf(e) });
    }
  };

  /**
   * Upload through /media as a PRIVATE asset (these are ID documents), then
   * record it. This once PUT to a backend-presigned S3 URL that always
   * returned 403, and then said "Uploaded" even when recording it failed.
   */
  const upload = async () => {
    if (!file) return;
    const isPdf = isPdfAsset(file);
    setFailure(null);
    setUploading(true);
    try {
      let { uri } = file;
      if (!isPdf) {
        // Phone cameras often save HEIC, which the media service rejects; send
        // JPEG, under its 1 MB image limit, shrinking until it fits.
        const compressed = await compressImageUnder(file.uri, MAX_IMAGE_BYTES);
        if (compressed.size !== null && compressed.size > MAX_IMAGE_BYTES) {
          setFailure({
            title: 'This photo is too large',
            body: 'It could not be made small enough. Try a closer, simpler shot.',
          });
          return;
        }
        uri = compressed.uri;
      }
      const uploaded = await uploadViaMedia(uri, {
        visibility: 'private',
        contentType: isPdf ? 'application/pdf' : 'image/jpeg',
        filename: `${type.toLowerCase()}-${Date.now()}.${isPdf ? 'pdf' : 'jpg'}`,
      });
      await api.post('/staff/documents/confirm', { key: uploaded.s3Key, type });
      void qc.invalidateQueries({ queryKey: ['staff-documents'] });
      toast.show({ message: 'Document saved securely.', tone: 'success' });
      router.back();
    } catch (err: unknown) {
      setFailure({ title: 'Upload failed', body: messageOf(err) });
    } finally {
      setUploading(false);
    }
  };

  return (
    <TaskActionFrame
      testID="staff-document-upload"
      title="Upload a document"
      action={{
        label: 'Upload',
        icon: 'cloud-upload',
        onPress: () => void upload(),
        disabled: !file || uploading,
        loading: uploading,
      }}
      error={failure}
      hint={file ? null : 'Choose a file first.'}
    >
      <StepHeading title="Type of document" />
      <ChipGroup<DocType>
        accessibilityLabel="Type of document"
        options={TYPES}
        value={[type]}
        onChange={(next) => setType(next[0] ?? type)}
      />
      <StepHeading title="File" detail="A PDF under 5 MB, or a photo." />
      <Tappable
        onPress={() => void pickFile()}
        accessibilityRole="button"
        accessibilityLabel="Choose a file"
        accessibilityHint={file ? `${file.name} is chosen. Choose again to replace it.` : undefined}
        style={[
          styles.picker,
          { backgroundColor: ds.colors.card, borderColor: ds.colors['border-strong'] },
        ]}
        pressedStyle={{ backgroundColor: ds.colors.muted }}
      >
        <Ionicons
          name={file ? 'document-attach' : 'folder-open-outline'}
          size={32}
          color={ds.colors['primary-ink']}
        />
        <Text variant="bodyStrong" style={styles.center}>
          {file ? file.name : 'Choose a file'}
        </Text>
        <Text variant="caption" tone="muted">
          {file ? 'Tap to choose a different file' : 'PDF or photo'}
        </Text>
      </Tappable>
    </TaskActionFrame>
  );
}

const styles = StyleSheet.create({
  picker: {
    alignItems: 'center',
    gap: 6,
    padding: 24,
    borderRadius: radiusRoles.card,
    borderWidth: 2,
    borderStyle: 'dashed',
  },
  center: { textAlign: 'center' },
});
