'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FileText } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { humanizeEnum, plural } from '@/lib/display';

type DocumentRequest = {
  id: string;
  type: string;
  purpose: string;
  status: 'PENDING' | 'PROCESSING' | 'DELIVERED' | 'REJECTED';
  documentUrl?: string | null;
  adminNotes?: string | null;
  requiredBy?: string | null;
  createdAt: string;
  resident?: {
    user: { name: string };
    flat: { block: string; number: string };
  };
};

const STATUS_META: Record<string, { label: string; color: string }> = {
  PENDING: { label: 'Pending', color: 'bg-amber-100 text-amber-700' },
  PROCESSING: { label: 'Processing', color: 'bg-blue-100 text-blue-700' },
  DELIVERED: { label: 'Delivered', color: 'bg-green-100 text-green-700' },
  REJECTED: { label: 'Rejected', color: 'bg-red-100 text-red-700' },
};

const FILTER_OPTIONS = ['ALL', 'PENDING', 'PROCESSING', 'DELIVERED', 'REJECTED'] as const;
type FilterOption = (typeof FILTER_OPTIONS)[number];

function RequestCard({
  req,
  onApprove,
  onReject,
}: {
  req: DocumentRequest;
  onApprove: (id: string, documentUrl: string, adminNotes: string) => void;
  onReject: (id: string, reason: string) => void;
}) {
  const meta = STATUS_META[req.status] ?? STATUS_META.PENDING;
  const [rejectMode, setRejectMode] = useState(false);
  const [reason, setReason] = useState('');
  const [docUrl, setDocUrl] = useState('');
  const [adminNotes, setAdminNotes] = useState('');

  const isDone = req.status === 'DELIVERED' || req.status === 'REJECTED';

  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <div className="mb-2 flex items-start justify-between">
        <div className="mr-4 min-w-0 flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-600">
              {humanizeEnum(req.type)}
            </span>
            <span className={cn('rounded-full px-2.5 py-1 text-xs font-medium', meta.color)}>
              {meta.label}
            </span>
          </div>
          <p className="mt-1 text-sm text-gray-700">{req.purpose}</p>
          {req.requiredBy && (
            <p className="mt-1 text-xs text-gray-400">
              Required by:{' '}
              {new Date(req.requiredBy).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </p>
          )}
          {req.adminNotes && (
            <p className="mt-2 border-l-2 border-gray-200 pl-2 text-xs italic text-gray-400">
              Note: {req.adminNotes}
            </p>
          )}
        </div>
        <div className="shrink-0 text-right">
          {req.resident && (
            <>
              <p className="text-xs font-medium text-gray-600">{req.resident.user.name}</p>
              <p className="text-xs text-gray-400">
                Flat {req.resident.flat.block}-{req.resident.flat.number}
              </p>
            </>
          )}
          <p className="mt-1 text-xs text-gray-400">
            {new Date(req.createdAt).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
          </p>
          {req.documentUrl && (
            <a
              href={req.documentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-1 block text-xs text-primary-600 hover:underline"
            >
              Download
            </a>
          )}
        </div>
      </div>

      {!isDone && (
        <div className="mt-3 border-t border-gray-50 pt-3">
          {!rejectMode ? (
            <>
              <div className="mb-3 space-y-2">
                <input
                  type="text"
                  value={docUrl}
                  onChange={(e) => setDocUrl(e.target.value)}
                  placeholder="Document URL (optional)"
                  className="w-full rounded-lg border border-gray-200 px-2.5 py-2 text-xs outline-none focus:border-primary-400"
                />
                <input
                  type="text"
                  value={adminNotes}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  placeholder="Admin notes (optional)"
                  className="w-full rounded-lg border border-gray-200 px-2.5 py-2 text-xs outline-none focus:border-primary-400"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  className="rounded-lg bg-green-500 px-3 py-1.5 text-xs text-white transition-colors hover:bg-green-600"
                  onClick={() => onApprove(req.id, docUrl, adminNotes)}
                >
                  Approve
                </button>
                <button
                  className="rounded-lg border border-red-200 px-3 py-1.5 text-xs text-red-600 transition-colors hover:bg-red-50"
                  onClick={() => setRejectMode(true)}
                >
                  Reject
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-2">
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Rejection reason…"
                className="min-h-[60px] w-full resize-none rounded-lg border border-gray-200 px-2.5 py-2 text-xs outline-none focus:border-red-400"
              />
              <div className="flex items-center gap-2">
                <button
                  className="rounded-lg bg-red-500 px-3 py-1.5 text-xs text-white transition-colors hover:bg-red-600"
                  disabled={!reason.trim()}
                  onClick={() => {
                    onReject(req.id, reason.trim());
                    setRejectMode(false);
                  }}
                >
                  Confirm Reject
                </button>
                <button
                  className="px-3 py-1.5 text-xs text-gray-500 hover:text-gray-700"
                  onClick={() => setRejectMode(false)}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function DocumentRequestsPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<FilterOption>('ALL');

  const { data, isLoading, isError, refetch } = useQuery<DocumentRequest[]>({
    queryKey: ['admin-doc-requests', filter],
    queryFn: () =>
      api.get<DocumentRequest[]>(
        `/document-requests${filter !== 'ALL' ? `?status=${filter}` : ''}`,
      ),
  });

  const { data: allData } = useQuery<DocumentRequest[]>({
    queryKey: ['admin-doc-requests', 'ALL'],
    queryFn: () => api.get<DocumentRequest[]>('/document-requests'),
  });

  const approveMutation = useMutation({
    mutationFn: ({
      id,
      documentUrl,
      adminNotes,
    }: {
      id: string;
      documentUrl: string;
      adminNotes: string;
    }) =>
      api.patch(`/document-requests/${id}/approve`, {
        ...(documentUrl ? { documentUrl } : {}),
        ...(adminNotes ? { adminNotes } : {}),
      }),
    onSuccess: () => {
      toast.success('Request approved');
      qc.invalidateQueries({ queryKey: ['admin-doc-requests'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api.patch(`/document-requests/${id}/reject`, { reason }),
    onSuccess: () => {
      toast.success('Request rejected');
      qc.invalidateQueries({ queryKey: ['admin-doc-requests'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const countFor = (f: FilterOption) => {
    if (!allData) return null;
    if (f === 'ALL') return allData.length;
    return allData.filter((r) => r.status === f).length;
  };

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Document Requests</h1>
        <p className="mt-1 text-sm text-gray-500">{plural(data?.length ?? 0, 'request')}</p>
      </div>

      <div className="mb-6 flex flex-wrap gap-2">
        {FILTER_OPTIONS.map((f) => {
          const count = countFor(f);
          return (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={cn(
                'flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
                filter === f
                  ? 'border-primary-500 bg-primary-500 text-white'
                  : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300',
              )}
            >
              {f === 'ALL' ? 'All' : (STATUS_META[f]?.label ?? f)}
              {count !== null && (
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-xs font-semibold',
                    filter === f ? 'bg-white text-primary-600' : 'bg-gray-100 text-gray-600',
                  )}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="space-y-3">
        {isLoading ? (
          <div className="py-16 text-center text-gray-400">Loading…</div>
        ) : isError ? (
          <ErrorState
            onRetry={refetch}
            message="Document requests couldn't be loaded. Please try again."
          />
        ) : !data?.length ? (
          <div className="flex flex-col items-center rounded-2xl border border-gray-200 bg-white py-16 text-center">
            <FileText className="mb-3 h-10 w-10 text-gray-300" />
            <p className="font-medium text-gray-500">No document requests yet</p>
            <p className="mt-1 text-sm text-gray-400">
              Resident requests for letters and certificates will appear here.
            </p>
          </div>
        ) : (
          data.map((req) => (
            <RequestCard
              key={req.id}
              req={req}
              onApprove={(id, documentUrl, adminNotes) =>
                approveMutation.mutate({ id, documentUrl, adminNotes })
              }
              onReject={(id, reason) => rejectMutation.mutate({ id, reason })}
            />
          ))
        )}
      </div>
    </div>
  );
}
