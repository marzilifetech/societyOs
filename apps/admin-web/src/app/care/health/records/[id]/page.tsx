'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, FileText, Trash2 } from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button, Card, Dialog, ErrorState, Text, showToast } from '@marzi/ui-web';

import { CareBody, CareHeader } from '@/components/care/chrome';
import { careApi } from '@/lib/care-api';
import { DOC_TYPES } from '@/lib/care-health';
import { fmtDateTime } from '@/lib/care-medical';

import { IconTile, LoadingRows } from '../../_components';

interface HealthRecord {
  id: string;
  name: string;
  type: string;
  date: string;
  uploadedAt: string;
  fileType: 'pdf' | 'image';
  url: string;
  shareUrl?: string;
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-border py-3 last:border-0">
      <Text as="dt" variant="body" tone="muted">
        {label}
      </Text>
      <Text as="dd" variant="bodyStrong" className="text-right">
        {value}
      </Text>
    </div>
  );
}

function RecordView({ record, onDelete }: { record: HealthRecord; onDelete: () => void }) {
  return (
    <div className="flex flex-col gap-4">
      {record.fileType === 'image' ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={record.url}
          alt={record.name}
          className="max-h-80 w-full rounded-card bg-muted object-contain"
        />
      ) : (
        <a
          href={record.url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex flex-col items-center gap-2 rounded-card border border-card-border bg-card p-8 text-center shadow-card hover:shadow-card-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <IconTile icon={FileText} tint="bg-band text-primary-ink" size="lg" />
          <Text as="span" variant="bodyStrong">
            Open the document
          </Text>
          <Text as="span" variant="caption" tone="muted">
            Opens in a new tab
          </Text>
        </a>
      )}

      <Card padding="none" className="px-4 py-1">
        <dl>
          <MetaRow
            label="Type"
            value={DOC_TYPES.find((t) => t.value === record.type)?.label ?? record.type}
          />
          <MetaRow label="Date" value={fmtDateTime(record.date)} />
          <MetaRow label="Uploaded" value={fmtDateTime(record.uploadedAt)} />
        </dl>
      </Card>

      <div className="flex gap-3">
        <Button asChild tone="outline" fullWidth>
          <a href={record.url} target="_blank" rel="noopener noreferrer">
            <ExternalLink aria-hidden="true" className="size-5" />
            Open
          </a>
        </Button>
        <Button tone="destructive" fullWidth icon={<Trash2 />} onPress={onDelete}>
          Delete
        </Button>
      </div>
    </div>
  );
}

export default function RecordDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery<HealthRecord>({
    queryKey: ['health-record', id],
    queryFn: () => careApi.get<HealthRecord>(`/health/records/${id}`),
    enabled: !!id,
  });

  const { mutate: deleteRecord, isPending: deleting } = useMutation({
    mutationFn: () => careApi.delete(`/health/records/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['health-records'] });
      showToast({ message: 'Record deleted', tone: 'success' });
      router.back();
    },
    onError: (err: Error) =>
      showToast({ message: err.message || 'We couldn’t delete it. Try again.', tone: 'danger' }),
  });

  let body: React.ReactNode = null;
  if (isLoading) body = <LoadingRows count={2} height={160} />;
  else if (isError)
    body = (
      <ErrorState
        title="We couldn’t load this record"
        body="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    );
  else if (data) body = <RecordView record={data} onDelete={() => setConfirmOpen(true)} />;

  return (
    <>
      <CareHeader title={data?.name ?? 'Health record'} back />
      <CareBody>{body}</CareBody>

      <Dialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Delete this record?"
        description={
          data
            ? `“${data.name}” will be removed from your health records. This can’t be undone.`
            : 'This record will be removed. This can’t be undone.'
        }
        footer={
          <>
            <Button tone="destructive" loading={deleting} onPress={() => deleteRecord()}>
              Yes, delete it
            </Button>
            <Button tone="ghost" disabled={deleting} onPress={() => setConfirmOpen(false)}>
              Keep it
            </Button>
          </>
        }
      />
    </>
  );
}
