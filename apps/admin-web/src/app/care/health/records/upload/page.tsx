'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, FileText, UploadCloud, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState, type FormEvent } from 'react';

import {
  Button,
  Card,
  ChipGroup,
  IconButton,
  Spinner,
  Text,
  TextField,
  cn,
  showToast,
} from '@marzi/ui-web';

import { CareBody, CareHeader } from '@/components/care/chrome';
import { careApi } from '@/lib/care-api';
import { DOC_TYPES, recordError } from '@/lib/care-health';

import { IconTile, nativeFieldClass, uploadViaCareMedia } from '../../_components';

type DocType = (typeof DOC_TYPES)[number]['value'];

export default function UploadRecordPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dateId = useId();
  const fileLabelId = useId();

  const [docType, setDocType] = useState<DocType | ''>('');
  const [docDate, setDocDate] = useState('');
  const [docName, setDocName] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [uploadedKey, setUploadedKey] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [tried, setTried] = useState(false);

  const error = recordError({ type: docType, name: docName, fileKey: uploadedKey, uploading });

  const { mutate, isPending } = useMutation({
    mutationFn: () =>
      careApi.post('/health/records', {
        // Field names + types must match CreateHealthRecordDto exactly — the API
        // runs a whitelisting ValidationPipe that 400s on unknown/extra props.
        type: docType, // HealthRecordType enum value
        title: docName.trim(),
        fileUrl: uploadedKey, // Marzi media s3_key; signed to a GET URL on read
        date: docDate ? new Date(docDate).toISOString() : new Date().toISOString(),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['health-records'] });
      showToast({ message: 'Record saved', tone: 'success' });
      router.back();
    },
    onError: (err: Error) =>
      showToast({ message: err.message || 'We couldn’t save it. Try again.', tone: 'danger' }),
  });

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setFileName(file.name);
    setUploadedKey(null);
    setUploading(true);
    try {
      const { s3Key } = await uploadViaCareMedia(file, 'private');
      setUploadedKey(s3Key);
      if (!docName.trim()) setDocName(file.name.replace(/\.[^.]+$/, ''));
    } catch (err) {
      setFileName(null);
      setUploadedKey(null);
      showToast({
        message: err instanceof Error ? err.message : 'We couldn’t upload that file. Try again.',
        tone: 'danger',
      });
    } finally {
      setUploading(false);
    }
  };

  const clearFile = () => {
    setFileName(null);
    setUploadedKey(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!error) mutate();
  };

  return (
    <>
      <CareHeader title="Add a record" back />
      <CareBody>
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <Text variant="label">What kind of document?</Text>
            <ChipGroup
              accessibilityLabel="Document type"
              options={DOC_TYPES.map((t) => ({ value: t.value, label: t.label }))}
              value={docType ? [docType] : []}
              onChange={(v) => setDocType(v[0] ?? '')}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Text as="label" htmlFor={dateId} variant="label">
              Date on the document (optional)
            </Text>
            <input
              id={dateId}
              type="date"
              value={docDate}
              onChange={(e) => setDocDate(e.target.value)}
              className={nativeFieldClass}
            />
          </div>

          <TextField
            id="care-record-name"
            label="Name"
            placeholder="For example: Blood test, January"
            value={docName}
            onChangeText={setDocName}
            error={tried && !docName.trim() ? 'Give the document a name.' : undefined}
            required
          />

          <div className="flex flex-col gap-2">
            <Text id={fileLabelId} variant="label">
              File
            </Text>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,application/pdf"
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              onChange={(e) => void handleFile(e.target.files?.[0])}
            />
            {!fileName ? (
              <button
                type="button"
                aria-describedby={fileLabelId}
                onClick={() => fileInputRef.current?.click()}
                className={cn(
                  'flex w-full flex-col items-center justify-center gap-1 rounded-card border-2 border-dashed border-border-strong bg-card py-8 transition-colors duration-fast hover:bg-muted',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                )}
              >
                <UploadCloud aria-hidden="true" className="mb-1 size-8 text-primary-ink" />
                <Text as="span" variant="bodyStrong">
                  Choose a file
                </Text>
                <Text as="span" variant="caption" tone="muted">
                  A photo or a PDF
                </Text>
              </button>
            ) : (
              <Card className="flex items-center gap-3">
                {uploading ? (
                  <span className="flex size-12 items-center justify-center">
                    <Spinner label="Uploading" />
                  </span>
                ) : (
                  <IconTile icon={FileText} tint="bg-band text-primary-ink" />
                )}
                <div className="flex min-w-0 flex-1 flex-col">
                  <Text as="span" variant="bodyStrong" className="break-words">
                    {fileName}
                  </Text>
                  <Text
                    as="span"
                    variant="caption"
                    className={cn(
                      'inline-flex items-center gap-1',
                      uploading ? 'text-muted-foreground' : 'text-tone-success-ink',
                    )}
                  >
                    {uploading ? (
                      'Uploading…'
                    ) : (
                      <>
                        <CheckCircle2 aria-hidden="true" className="size-4" /> Uploaded
                      </>
                    )}
                  </Text>
                </div>
                {!uploading && (
                  <IconButton
                    icon={<X />}
                    accessibilityLabel="Remove this file"
                    onPress={clearFile}
                  />
                )}
              </Card>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Button type="submit" size="lg" fullWidth loading={isPending} disabled={uploading}>
              {isPending ? 'Saving…' : 'Save record'}
            </Button>
            {tried && error && (
              <p role="alert" className="text-center text-caption text-tone-danger-ink">
                {error}
              </p>
            )}
          </div>
        </form>
      </CareBody>
    </>
  );
}
