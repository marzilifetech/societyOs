'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FileText, ExternalLink, Trash2 } from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';

import { showToast } from '@marzi/ui-web';

import { CareHeader, CareBody } from '@/components/care/chrome';
import { Button, Modal, cn } from '@/components/primitives';
import { careApi } from '@/lib/care-api';

import { LoadingRows, ErrorRetry, cardClass } from '../../_components';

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
    <div className="flex items-center justify-between border-b border-gray-100 py-2.5 last:border-0">
      <span className="text-[13px] text-gray-500">{label}</span>
      <span className="text-[13px] font-medium text-gray-900">{value}</span>
    </div>
  );
}

export default function RecordDetailPage() {
  const params = useParams<{ id: string }>();
  const { id } = params;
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
      showToast({ message: err.message ?? 'Could not delete record.', tone: 'danger' }),
  });

  return (
    <>
      <CareHeader title={data?.name ?? 'Health record'} back />

      <CareBody>
        {isLoading && <LoadingRows count={2} />}
        {isError && <ErrorRetry message="Could not load record." onRetry={() => refetch()} />}

        {data && (
          <>
            {/* Preview */}
            {data.fileType === 'image' ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={data.url}
                alt={data.name}
                className="mb-4 max-h-80 w-full rounded-2xl bg-gray-100 object-contain"
              />
            ) : (
              <a
                href={data.url}
                target="_blank"
                rel="noopener noreferrer"
                className={cn(
                  cardClass,
                  'mb-4 flex flex-col items-center justify-center p-8 transition-colors active:bg-gray-50',
                )}
              >
                <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-50 text-primary-600">
                  <FileText className="h-7 w-7" />
                </div>
                <p className="text-[14px] font-semibold text-gray-900">Open document</p>
                <p className="mt-0.5 text-[12px] text-gray-500">Opens in a new tab</p>
              </a>
            )}

            {/* Metadata */}
            <div className={cn(cardClass, 'mb-4 px-4 py-2')}>
              <MetaRow label="Type" value={data.type} />
              <MetaRow label="Date" value={new Date(data.date).toLocaleDateString()} />
              <MetaRow label="Uploaded" value={new Date(data.uploadedAt).toLocaleDateString()} />
            </div>

            {/* Actions */}
            <div className="flex gap-3">
              <a href={data.url} target="_blank" rel="noopener noreferrer" className="flex-1">
                <Button
                  variant="secondary"
                  fullWidth
                  className="h-12 rounded-xl"
                  leadingIcon={<ExternalLink className="h-4 w-4" />}
                >
                  Open
                </Button>
              </a>
              <Button
                variant="danger"
                className="h-12 flex-1 rounded-xl"
                leadingIcon={<Trash2 className="h-4 w-4" />}
                onClick={() => setConfirmOpen(true)}
              >
                Delete
              </Button>
            </div>
          </>
        )}
      </CareBody>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Delete record?"
        description="This permanently removes the document from your health records. This can't be undone."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmOpen(false)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="danger" loading={deleting} onClick={() => deleteRecord()}>
              Delete
            </Button>
          </>
        }
      >
        <p className="text-[13px] text-gray-600">
          {data ? `“${data.name}” will be deleted.` : 'This record will be deleted.'}
        </p>
      </Modal>
    </>
  );
}
